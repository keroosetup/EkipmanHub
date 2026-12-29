import { Library } from "../src/drivers/library";
import { keyBridge } from "../src/drivers/key-bridges";
import { arrange } from "../src/drivers/key-layout";
import { wrapKeyboard } from "../src/drivers/keyboard";
import { lightBridge } from "../src/drivers/light-bridges";
import { effectNames } from "../src/drivers/light-names";
import { viaLight } from "../src/drivers/via-light";
import { groupDevices } from "../src/shared/enumerate";
import { onSite, SITES } from "../src/shared/sites";
import { allDevices, deviceSite, pickFits } from "../src/state/devices";
import { KEYBOARD_SETTINGS } from "../src/state/settings/keyboard";
import { expect, test } from "vitest";

const st = (o: object) => ({ brand: "X", name: "X", firmware: [], connectionType: "Wired", activeProfile: 0, ...o }) as never;

/** AULA HFD ailesini taklit eder. */
function hfd() {
  const rt = [0x29, 0x04, 0x1a].map((u, i) => ({ slot: i, axisType: 1, actuationMm: 1.2, rapidTriggerEnabled: false, pressRtMm: 0, releaseRtMm: 0, u }));
  const light = { mode: 1, red: 255, green: 0, blue: 0, randomColor: true, brightness: 5, speed: 2 },
    calls: unknown[] = [];
  return {
    calls,
    light,
    rt,
    readSwitch: 1,
    open: async () => {},
    close: async () => {},
    setPollingRate: async () => 1,
    setBrightness: async () => {},
    setLightingEffect: async () => {},
    readStatus: async () =>
      st({
        name: "AULA WIN60",
        brand: "AULA",
        aulaHfd: { lighting: { ...light } },
        lightingEffects: [
          { id: "0", label: "Off" },
          { id: "1", label: "Static" },
          { id: "2", label: "Breathing" },
        ],
        lightingEffect: String(light.mode),
        brightness: { value: light.brightness, min: 0, max: 5 },
      }),
    readKeyMatrix: async () => rt.map((r) => ({ slot: r.slot, kind: "keyboard", hidUsage: r.u, modMask: 0 })),
    readMagneticRt: async () => rt.map((r) => ({ ...r })),
    setMagneticRt: async (l: { slot: number }[]) => {
      calls.push(l);
      for (const p of l) Object.assign(rt[p.slot]!, p);
    },
    setLighting: async (l: object) => {
      Object.assign(light, l);
    },
  };
}
test("AULA HFD: tuş mesafesi ve ışık ortak sayfaya bağlanır", async () => {
  const raw = hfd(),
    c = wrapKeyboard(raw),
    s = await c.readStatus();
  expect(s.name).toBe("AULA WIN60");
  expect(s.matrix).toEqual([[0x29], [0x1a], [0x04]]);
  expect(s.rtMode).toBe("full");
  let k = await c.readKeys!();
  expect(k["2:0"]).toEqual({ travel: 1.2, rt: { enabled: false, press: 0.1, release: 0.1 } });
  await c.writeKeys!([{ id: "2:0", travel: 0.4, rt: { enabled: true, press: 0.12, release: 0.2 } }]);
  expect(raw.calls).toEqual([[{ slot: 1, actuationMm: 0.4, rapidTriggerEnabled: true, pressRtMm: 0.12, releaseRtMm: 0.2 }]]);
  k = await c.readKeys!();
  expect(k["2:0"]).toEqual({ travel: 0.4, rt: { enabled: true, press: 0.12, release: 0.2 } });
  expect(k["0:0"]!.travel).toBe(1.2);
  expect(s.light).toMatchObject({ modes: ["Kapalı", "Sabit", "Nefes alma"], mode: "Sabit", color: "#ff0000", brightness: 100 });
  const want = { ...s.light!, mode: "Nefes alma", color: "#00ff00", brightness: 60, speed: 4 };
  expect(KEYBOARD_SETTINGS.light.check(want, s)).toBeNull();
  await c.setLight!(want);
  expect(raw.light).toMatchObject({ mode: 2, red: 0, green: 255, brightness: 3, speed: 4, randomColor: false });
  expect(KEYBOARD_SETTINGS.light.equal!(want, (await c.readStatus()).light!)).toBe(true);
});
test("MCHOSE: ince hassasiyetli tuşa uzun mesafe yazılınca adım değişir, dokunulmayan ayar gönderilmez", async () => {
  const sent: unknown[] = [],
    t = [{ actuation: 120, keyMode: 1, rapidTriggerPress: 100, rapidTriggerRelease: 100, pressPrecision: 2, releasePrecision: 0 }],
    b = keyBridge(
      new Library({
        readKeyTravel: async () => t,
        setKeyTravel: async (_p: number, l: unknown) => {
          sent.push(l);
        },
      }),
      st({ mchose: { travel: t, layout: [{ index: 0, usage: 4 }] } }),
    )!;
  expect((await b.read())[0]).toEqual({ usage: 4, ref: 0, set: { travel: 1.2, rt: { enabled: true, press: 0.1, release: 1 } } });
  await b.write([{ ref: 0, rt: { enabled: true, press: 1, release: 0.5 } }]);
  expect(sent[0]).toEqual([{ index: 0, pressPrecision: 0, rapidTriggerPress: 100, rapidTriggerRelease: 50 }]);
});
test("Keychron: aynı ayarlı tuşlar tek pakette yazılır ve kaydedilir", async () => {
  const log: Record<string, unknown>[] = [];
  let saved = 0;
  const key = { mode: 0, distance: 0, advancePress: 0, advanceRelease: 0, advanceMode: 0 };
  const b = keyBridge(
    new Library({
      readProfile: async () => ({
        global: { ...key, mode: 1, distance: 20, advancePress: 3, advanceRelease: 3 },
        keys: [
          [key, key],
          [key, { ...key, advanceMode: 3 }],
        ],
      }),
      readKeymap: async () => [
        [4, 5],
        [6, 7],
      ],
      setTravel: async (s: Record<string, unknown>) => {
        log.push(s);
      },
      saveProfile: async () => {
        saved++;
      },
    }),
    st({ keychron: { unit: 0.1, cols: 2, travel: null } }),
  )!;
  const s = await b.read();
  expect(s.map((x) => x.usage)).toEqual([4, 5, 6]);
  expect(s[0]!.set.travel).toBe(2);
  await b.write([
    { ref: 0, travel: 1 },
    { ref: 1, travel: 1 },
  ]);
  expect(log).toHaveLength(1);
  expect(log[0]).toMatchObject({ workMode: 1, press: 10, sensitivePress: 3, keyMode: 0 });
  expect((log[0]!.buffer as number[])[0]).toBe(3);
  expect(saved).toBe(1);
});
test("VIA ışığı: mod, renk ve hız yazılıp geri okunur", async () => {
  const m = new Map<string, number[]>([
    ["3,1", [128]],
    ["3,2", [5]],
    ["3,3", [100]],
    ["3,4", [0, 255]],
  ]);
  let saved = 0;
  const c = {
    readCustomValue: async (i: number[]) => m.get(i.join())!,
    setCustomValue: async (i: number[], v: number[]) => {
      m.set(i.join(), v);
      return v;
    },
    saveCustomChannel: async () => {
      saved++;
    },
  };
  const l = (await viaLight(new Library(c), { channel: 3, effects: 44 }))!;
  expect(l.state).toMatchObject({ mode: "Mod 5", color: "#ff0000", brightness: 50, speed: 100 });
  const want = { ...l.state, mode: "Mod 7", color: "#1e90ff", brightness: 80 };
  await l.write(want);
  expect(m.get("3,2")).toEqual([7]);
  expect(saved).toBe(0);
  await l.save!();
  expect(saved).toBe(1);
  expect(KEYBOARD_SETTINGS.light.equal!(want, (await viaLight(new Library(c), { channel: 3, effects: 44 }))!.state)).toBe(true);
  expect(KEYBOARD_SETTINGS.light.equal!({ ...want, color: "#ff0000" }, (await viaLight(new Library(c), { channel: 3, effects: 44 }))!.state)).toBe(false);
});
test("tuş dizilişi ve efekt adları", async () => {
  expect(arrange([4, 0x29, 0x1e, 0xe0, 0x99])).toEqual([[0x29, 0x1e], [4], [0xe0], [0x99]]);
  expect(arrange([0x29, 0x3a, 0x1e])[0]).toEqual([0x29, 0x3a]);
  expect(
    effectNames([
      { id: "1", label: "Breath" },
      { id: "2", label: "Breathing" },
      { id: "3", label: "Bilinmeyen_Efekt" },
    ]).map((e) => e.name),
  ).toEqual(["Nefes alma", "Nefes alma 2", "Bilinmeyen Efekt"]);
  expect(await lightBridge(new Library({}), st({}))).toBeNull();
});
test("Wraith cihazları Wraith sayfasına gider, başka siteye çıkılamaz", () => {
  const dev = (vendorId: number, productId: number, product: string, usage: number) => groupDevices([{ vendorId, productId, product, usagePage: 1, usage }])[0]!;
  expect(deviceSite(dev(0x2e3c, 0xc365, "Gaming Keyboard", 6), undefined)?.url).toBe("https://wraith.software/");
  expect(deviceSite(dev(0x093a, 0x522c, "2.4G Receiver", 2), undefined)?.url).toBe("https://www.w1.software/");
  expect(dev(0x093a, 0x522c, "incott 8K wireless mouse", 2).name).not.toContain("Wraith");
  expect(deviceSite(dev(0x1111, 1, "Gaming Keyboard", 6), { title: "Wraith W65", vendor: "Wraith Esports", type: "Keyboard", image: "", handle: "" })?.first).toBe(true);
  expect(allDevices({ raw: [], audio: [], showDemo: true, custom: [] }).every((d) => !deviceSite(d, undefined))).toBe(true);
  // RS7 takılıyken listeden W65 seçilse bile Wraith sayfası açılmaz.
  const W = { title: "Wraith W65 Klavye", vendor: "Wraith Esports", type: "Keyboard", image: "", handle: "w65" },
    rs7 = dev(0x373b, 0x1220, "ATK RS7 Air", 6);
  expect(pickFits(rs7, W)).toBe(false);
  expect(deviceSite(rs7, W)?.first).toBeUndefined();
  expect(pickFits(rs7, { ...W, title: "VXE V75", vendor: "VXE" })).toBe(false);
  expect(pickFits(rs7, { ...W, title: "ATK RS7 Air", vendor: "ATK" })).toBe(true);
  expect(pickFits({ brandId: null }, W)).toBe(true);
  const w1 = SITES.find((s) => s.key === "wraith-mouse")!;
  expect(["https://legacy.w1.software/", "https://www.w1.software/a"].every((u) => onSite(w1, u))).toBe(true);
  expect(["http://www.w1.software/", "https://w1.software.evil.com/", "https://evilw1.software/", "file:///c:/"].some((u) => onSite(w1, u))).toBe(false);
});
