import { clearOldEq } from "../electron/old-eq";
import { ATK_EFFECTS, atkStandIn } from "../src/drivers/atk";
import { pickSession } from "../src/drivers/openmouse";
import { audioDevices } from "../src/shared/audio-devices";
import { groupDevices } from "../src/shared/enumerate";
import { type KeyboardClient, type MouseClient } from "../src/shared/types";
import { preamp } from "../src/sound/modes";
import { KEYBOARD_SETTINGS } from "../src/state/settings/keyboard";
import { MOUSE_SETTINGS } from "../src/state/settings/mouse";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";

(globalThis as { window?: unknown }).window ??= globalThis;
/** WLMouse yapılandırma arayüzünü taklit eder: yazılanı saklar, okununca geri verir. */
function beast() {
  const mem = new Map<string, number[]>(),
    log: number[][] = [];
  let last = new Uint8Array(64);
  const init: [number, number, number[]][] = [
    [0, 0x81, [1, 0, 0, 2, 18]],
    [0, 0x83, [0, 76]],
    [0, 0x87, [1, 0, 120]],
    [1, 0x80, [1, 1]],
    [1, 0x81, [1, 2, 1, 0x90, 1, 0x90, 3, 0x20, 3, 0x20]],
    [1, 0x82, [1, 2]],
    [2, 0x80, [1, 0, 4, 0, 4, 255, 0, 0]],
    [2, 0x82, [1, 0, 128]],
  ];
  init.forEach(([p, c, v]) => mem.set(`${p}:${c}`, v));
  const dev = {
    vendorId: 0x36a7,
    productId: 0xa860,
    productName: "BEAST G 8K RECEIVER",
    opened: false,
    collections: [{ usagePage: 0xffff, usage: 0, inputReports: [], outputReports: [], featureReports: [{ reportId: 0, items: [{ reportSize: 8, reportCount: 64 }] }], children: [] }],
    open: async () => {
      dev.opened = true;
    },
    close: async () => {
      dev.opened = false;
    },
    addEventListener() {},
    removeEventListener() {},
    sendReport: async () => {},
    sendFeatureReport: async (_: number, d: Uint8Array) => {
      last = new Uint8Array(d);
      log.push([...d.slice(2, 6 + d[3]!)]);
      if (d[5]! < 0x80) mem.set(`${d[4]}:${d[5]! | 0x80}`, [...d.slice(6, 6 + d[3]!)]);
    },
    receiveFeatureReport: async () => {
      const r = new Uint8Array(64);
      r[0] = 0xa1;
      r[4] = last[4]!;
      r[5] = last[5]!;
      const v = mem.get(`${last[4]}:${last[5]}`) ?? [1, 1];
      r[3] = v.length;
      r.set(v, 6);
      return new DataView(r.buffer);
    },
  };
  return { dev: dev as unknown as HIDDevice, log, mem };
}
test("Beast G: alıcı ışığı ve uyku süresi okunur, yazılır, doğrulanır", async () => {
  const { dev, log } = beast(),
    s = pickSession([dev])!;
  expect(s.kind).toBe("mouse");
  const c = s.client as MouseClient;
  await c.open!();
  let st = await c.readStatus();
  expect(st.name).toMatch(/Beast G/i);
  expect(st.batteryPercent).toBe(76);
  expect(st.dongleLight).toMatchObject({ modes: ["Kapalı", "Sabit", "Nefes alma"], mode: "Sabit", color: "#ff0000", brightness: 51 });
  expect(MOUSE_SETTINGS.dongleLight.can(c, st)).toBe(true);
  expect(MOUSE_SETTINGS.sleep.can(c, st)).toBe(true);
  const want = { ...st.dongleLight!, mode: "Nefes alma", color: "#00ff10", brightness: 80, speed: 5 };
  log.length = 0;
  await c.setDongleLight!(want);
  expect(log).toContainEqual([1, 8, 2, 0, 1, 0, 5, 0, 2, 0, 255, 16]);
  expect(log).toContainEqual([1, 3, 2, 2, 1, 0, 204]);
  st = await c.readStatus();
  expect(st.dongleLight).toMatchObject({ mode: "Nefes alma", color: "#00ff10", brightness: 80, speed: 5 });
  expect(MOUSE_SETTINGS.dongleLight.equal!(want, st.dongleLight!)).toBe(true);
  await c.setSleep!(300);
  expect((await c.readStatus()).sleepSeconds).toBe(300);
}, 60000);

/** ATK klavye: komut 0x02/0x03 ve 0x07/0x08 değerlerini bellekte tutar. */
function atk(productId: number, name: string) {
  let on: ((e: unknown) => void) | null = null;
  const mem = new Map<string, number[]>([
    ["l", [2, 0, 40, 1, 2, 3, 70, 0]],
    ["t", [0x04, 0xb0]],
  ]);
  const dev = {
    vendorId: 0x373b,
    productId,
    productName: name,
    opened: false,
    collections: [{ usagePage: 0xff60, usage: 0x61, inputReports: [], outputReports: [], featureReports: [], children: [] }],
    open: async () => {
      dev.opened = true;
    },
    close: async () => {},
    addEventListener: (_: string, f: never) => {
      on = f;
    },
    removeEventListener: () => {
      on = null;
    },
    sendReport: async (_: number, d: Uint8Array) => {
      const r = new Uint8Array(d);
      if (d[0] === 7) mem.set("l", [...d.slice(2, 10)]);
      if (d[0] === 8) r.set(mem.get("l")!, 2);
      queueMicrotask(() => on?.({ device: dev, reportId: 0, data: new DataView(r.buffer) }));
    },
  };
  return { dev: dev as unknown as HIDDevice, mem };
}
test("RS7 Air: katalogda olmayan kimlikle de bağlanır, ışık modu değişir", async () => {
  expect(atkStandIn(atk(0x1220, "ATK RS7 Air").dev)).toBeNull();
  expect(atkStandIn(atk(0x7777, "ATK RS7 Air").dev)?.name).toBe("ATK RS7 Air");
  expect(atkStandIn(atk(0x7777, "ATK Mouse").dev)).toBeNull();
  expect(atkStandIn(atk(0x1176, "ATK x QK Hex80").dev)).toBeNull();
  for (const pid of [0x1220, 0x7777]) {
    const { dev, mem } = atk(pid, "ATK RS7 Air"),
      s = pickSession([dev])!;
    expect(s.kind).toBe("keyboard");
    const c = s.client as KeyboardClient;
    await c.open!();
    let st = await c.readStatus();
    expect(st.name).toBe("ATK RS7 Air");
    expect(st.matrix).toHaveLength(6);
    expect(c.readKey).toBeDefined();
    expect(st.light).toMatchObject({ mode: "Tek renk sabit", color: "#010203", brightness: 70 });
    expect(st.light!.modes).toHaveLength(ATK_EFFECTS.length);
    const want = { ...st.light!, mode: "Nefes alma", color: "#ff8000", brightness: 90, speed: 128 };
    expect(KEYBOARD_SETTINGS.light.check(want, st)).toBeNull();
    await c.setLight!(want);
    expect(mem.get("l")!.slice(0, 7)).toEqual([6, 0, 128, 255, 128, 0, 90]);
    st = await c.readStatus();
    expect(KEYBOARD_SETTINGS.light.equal!(want, st.light!)).toBe(true);
    expect(KEYBOARD_SETTINGS.light.equal!({ ...want, mode: "Lazer" }, st.light!)).toBe(false);
  }
}, 60000);
test("kulaklık kimliği addan bağımsız tanınır", () => {
  expect(groupDevices([{ vendorId: 0x046d, productId: 0x0af7, product: "PRO X 2 LIGHTSPEED" }])[0]).toMatchObject({ category: "audio", name: "Logitech G PRO X 2", brandId: "logitech-g" });
  const a = (l: string) => audioDevices([{ kind: "audiooutput", deviceId: "x", label: l }])[0]!;
  expect(a("Kulaklık (2- USB Audio) (0951:16ed)")).toMatchObject({ name: "HyperX Cloud Alpha S", brandId: "hyperx", audioMatch: "USB Audio" });
  expect(a("Speakers (K7) (2972:0047)")).toMatchObject({ name: "FiiO K7", brandId: "fiio" });
});
test("eski ekolayzer dosyası boşaltılır, başka dosyaya dokunulmaz", async () => {
  expect(preamp([6, 0, 0])).toBe(-6);
  expect(preamp([-3])).toBeLessThanOrEqual(0);
  const dir = await mkdtemp(path.join(tmpdir(), "eq-")),
    f = path.join(dir, "uph.txt"),
    main = path.join(dir, "config.txt");
  await clearOldEq(dir);
  await writeFile(main, "Include: uph.txt");
  await writeFile(f, `Device: all\r\nPreamp: -6 dB\r\n${"Filter 1: ON PK\r\n".repeat(5)}`);
  await clearOldEq(dir);
  expect(await readFile(f, "utf8")).not.toContain("Filter");
  expect(await readFile(main, "utf8")).toBe("Include: uph.txt");
});
