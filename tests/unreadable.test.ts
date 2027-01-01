import { expect, test, vi } from "vitest";
import { Library } from "../src/drivers/library";
import { keyBridge } from "../src/drivers/key-bridges";
import { wrapKeyboard } from "../src/drivers/keyboard";
import { pickSession } from "../src/drivers/openmouse";
import { wrapMouse } from "../src/drivers/mouse";
import type { KeyboardState, MouseClient, MouseState } from "../src/shared/types";
import { KEYBOARD_SETTINGS } from "../src/state/settings/keyboard";
import { MOUSE_SETTINGS } from "../src/state/settings/mouse";
import { fakeDesktop } from "./fake-desktop";

const desk = fakeDesktop();
Object.assign(globalThis.window, { setTimeout, clearTimeout });

/** Ayarını geri bildirmeyen gerçek bir sürücü: SteelSeries Rival 3. Mouse yalnızca yazılım sürümünü söyler. */
function rival3() {
  const sent: number[][] = [];
  const plug = (): HIDDevice => {
    const on = new Set<(e: unknown) => void>();
    const device = {
      vendorId: 0x1038, productId: 0x1824, productName: "SteelSeries Rival 3", opened: false, collections: [{ usagePage: 0xffc0, usage: 1, inputReports: [], outputReports: [], featureReports: [], children: [] }],
      open: async () => void (device.opened = true),
      close: async () => void (device.opened = false),
      addEventListener: (_: string, f: (e: unknown) => void) => void on.add(f),
      removeEventListener: (_: string, f: (e: unknown) => void) => void on.delete(f),
      sendReport: async (_: number, data: BufferSource) => {
        const bytes = [...new Uint8Array(ArrayBuffer.isView(data) ? data.buffer : data)];
        sent.push(bytes);
        queueMicrotask(() => on.forEach((f) => f({ device, reportId: 0, data: new DataView(Uint8Array.from([16, 0]).buffer) })));
      },
      sendFeatureReport: async () => {},
    };
    return device as unknown as HIDDevice;
  };
  const open = async (): Promise<MouseClient> => {
    const s = pickSession([plug()], "mouse");
    if (s?.kind !== "mouse") throw new Error("sürücü yok");
    return s.client;
  };
  return { sent, open };
}
test("ayarını geri bildirmeyen mouse çıkarılıp takılınca son yazılanları gösterir, varsayılanı değil", async () => {
  const { sent, open } = rival3();
  let c = await open();
  const first = await c.readStatus();
  expect(first.blind).toBe(true);
  await c.setDpiStages!([{ x: 1200, y: 1200 }]);
  await c.setPollingRate!(first.pollingRates.find((x) => x !== first.pollingRateHz)!);
  const wrote = await c.readStatus();
  await c.close();
  expect(sent.length).toBeGreaterThan(2);
  c = await open();
  const again = await c.readStatus();
  expect([again.dpi, again.pollingRateHz]).toEqual([1200, wrote.pollingRateHz]);
  expect(again.pollingRateHz).not.toBe(first.pollingRateHz);
  // Bozuk veya başka biçimde bir kayıt sürücüye karışmaz.
  desk.storage.set("uph.sonyazilan", JSON.stringify(Object.fromEntries(Object.keys(JSON.parse(desk.storage.get("uph.sonyazilan")!) as object).map((k) => [k, { fields: { lastWritten: "bozuk", pollingRateHz: [1] } }]))));
  expect((await (await open()).readStatus()).pollingRateHz).toBe(first.pollingRateHz);
});

test("Razer klavye hangi ışığın yandığını söylemez: seçim 'olmadı' sayılmaz ve sonraki takışta hatırlanır", async () => {
  const device = { vendorId: 0x1532, productId: 0x0241, productName: "Razer BlackWidow" };
  const sent: string[] = [];
  let level = 200;
  const raw = () => ({
    device,
    readStatus: async () => ({ brand: "Razer", name: "BlackWidow", firmware: [], connectionType: "Wired", lightingEffects: [{ id: "off", label: "Lights off" }, { id: "white", label: "Static white" }], lightingEffect: null, brightness: { value: level, min: 0, max: 255 } }),
    setLightingEffect: async (id: string) => void sent.push(id),
    setBrightness: async (v: number) => void (level = v),
  });
  const light = KEYBOARD_SETTINGS.light;
  const c = wrapKeyboard(raw());
  const before = (await c.readStatus()).light!;
  expect(before).toMatchObject({ blind: true, mode: null, modes: ["Kapalı", "Sabit beyaz"] });
  // Mod daha seçilmemişken yalnızca parlaklık değişebilir.
  expect(light.check({ ...before, brightness: 50 }, { light: before } as KeyboardState)).toBe(null);
  await c.setLight!({ ...before, brightness: 50 });
  expect([sent, level]).toEqual([[], 128]);
  const asked = { ...before, mode: "Sabit beyaz", brightness: 50 };
  await c.setLight!(asked);
  expect(sent).toEqual(["white"]);
  expect(light.equal!(asked, (await c.readStatus()).light!)).toBe(true);
  expect((await wrapKeyboard(raw()).readStatus()).light!.mode).toBe("Sabit beyaz");
});

const status = (o: object) => ({ brand: "X", name: "X", ui: {}, batteryPercent: null, batteryState: "Unknown", connectionType: "Wired", dpi: 800, pollingRateHz: 1000, liftOffDistance: "Low", firmware: [], ...o });
const read = (o: object): Promise<MouseState> => wrapMouse({ readStatus: async () => status(o), setLiftOffDistance: async () => {} }).readStatus();
test("mouse'un almadığı kaldırma mesafesi seçenek olarak çıkmaz", async () => {
  expect((await read({ ui: { family: "rawm" } })).lods).toEqual(["Low", "High"]);
  expect((await read({ ui: { family: "egg-ot" } })).lods).toEqual(["Medium", "High"]);
  expect((await read({ ui: { family: "lamzu-atlantis" } })).lods).toEqual(["Low", "Medium"]);
  expect((await read({ eggLodOptions: ["0.7 mm", "1.0 mm", "1.2 mm"] })).lods).toEqual(["Low", "Medium"]);
  expect((await read({ supportedLiftOffDistances: ["High"] })).lods).toEqual(["High"]);
  expect((await read({ ui: { hideLodLow: true } })).lods).toEqual(["Medium", "High"]);
  expect((await read({})).lods).toEqual(["Low", "Medium", "High"]);
  expect((await read({ ui: { family: "mchose-v3" } })).lod).toBe(null);
});

test("yedekten dönerken yazılamayan tek tuş ötekileri durdurmaz, sol tık hep bir yerde kalır", async () => {
  const s = { buttons: { Left: "Right Click", Right: "Left Click", Back: "Forward", DPI: "DPI Loop" }, buttonOptions: ["Left Click", "Right Click", "Forward", "Backward", "DPI Loop"] } as unknown as MouseState;
  const { buttons } = MOUSE_SETTINGS;
  const saved = { Left: "Left Click", Right: "Right Click", Back: "Backward", DPI: "Custom" };
  const back = buttons.restore!(saved, s)!;
  expect(back).toEqual({ value: { Left: "Left Click", Right: "Right Click", Back: "Backward" }, partial: true });
  const order: string[] = [];
  const now: Record<string, string> = { ...s.buttons };
  const client = {
    setButton: async (b: string, a: string) => {
      now[b] = a;
      // Gerçek sürücü de sol tıksız kalan yazmayı reddeder.
      if (!Object.values(now).includes("Left Click")) throw new Error("Keep at least one button as Left Click.");
      order.push(b);
    },
  } as unknown as MouseClient;
  await buttons.write(client, { Right: "Right Click", Left: "Left Click" }, s);
  expect(order).toEqual(["Left", "Right"]);
  expect(buttons.restore!({ DPI: "DPI Loop" }, s)).toEqual({ value: null, partial: false });
});
test("listede olmayan ama aralıktaki uyku süresi yedekten geri yazılabilir", () => {
  const s = { sleepOptions: [10, 60, 600] } as unknown as MouseState;
  const { sleep } = MOUSE_SETTINGS;
  expect(sleep.restore!(180, s)).toEqual({ value: 180, loose: true });
  expect(sleep.restore!(60, s)).toEqual({ value: 60, loose: false });
  expect(sleep.restore!(9999, s)).toBe(null);
});
test("DPI'ı yuvarlayan mouse'ta en yakın değer 'olmadı' sayılmaz", async () => {
  const s = await wrapMouse({ readStatus: async () => status({ brand: "A4Tech", ui: { family: "a4tech" }, dpi: 770 }), setDpi: async () => {}, getDpiOptions: () => [100, 200, 300, 6000] }).readStatus();
  const { dpi } = MOUSE_SETTINGS;
  const got = dpi.read(s)!;
  expect(dpi.equal!({ stages: [{ x: 800, y: 800 }] }, got)).toBe(true);
  expect(dpi.equal!({ stages: [{ x: 900, y: 900 }] }, got)).toBe(false);
  expect(dpi.restore!({ stages: [{ x: 990, y: 990 }] }, s)!.value).toEqual({ stages: [{ x: 1000, y: 1000 }] });
});
test("SteelSeries klavyede tuş hassasiyeti klavyenin belleğine de kaydedilir", async () => {
  const log: unknown[] = [];
  const keys = [{ usage: 4, tenthsMm: 10 }];
  const st = { brand: "SteelSeries", name: "Apex Pro", firmware: [], steelseries: { profile: { keys } } };
  const lib = new Library({ readStatus: async () => st, readAnalogProfile: async () => {}, setActuation: vi.fn(async (u: number[], t: number) => void log.push([u, t])), saveProfile: async () => void log.push("kaydet") });
  await keyBridge(lib, st as never)!.write([{ ref: 4, travel: 1.5 }]);
  expect(log).toEqual([[[4], 15], "kaydet"]);
});
test("tuş ve görev adları markanın yazışından bağımsız Türkçe görünür", async () => {
  const { actionText } = await import("../src/ui/text");
  const pairs = { "Left Click": "Sol tık", "Left click": "Sol tık", Backward: "Geri", "Back (5)": "Geri tuşu (5)", Disable: "Devre dışı", "DPI +": "DPI artır", "Button 8": "Tuş 8", "Side 11": "Yan tuş 11", "Profile 3": "Profil 3", "Left Ctrl": "Sol Ctrl", "Right Windows": "Sağ Windows", "Custom (00 15 00 06)": "Özel", "Next track": "Sonraki parça", F5: "F5", A: "A" };
  for (const [name, text] of Object.entries(pairs)) expect(actionText(name), name).toBe(text);
});
test("ara parlaklık (%78) kademeli cihazda renk ve mod değiştirmeyi engellemez, yedekten en yakın kademeye döner", () => {
  const now = { modes: ["Sabit", "Dalga"], mode: "Sabit", color: "#ff0000", brightness: 78, brightnessLevels: [25, 50, 75, 100] };
  const s = { lighting: now } as unknown as MouseState;
  const { lighting } = MOUSE_SETTINGS;
  expect(lighting.check({ ...now, color: "#00ff00" }, s)).toBe(null);
  expect(lighting.check({ ...now, brightness: 60 }, s)).not.toBe(null);
  expect(lighting.restore!(now, { lighting: { ...now, brightness: 25 } } as unknown as MouseState)!.value!.brightness).toBe(75);
});
test("HyperX Pulsefire Haste Hz'ini hep 1000 bildirir: son yazılan gösterilir", async () => {
  const device = { vendorId: 0x03f0, productId: 0x0f8f, productName: "HyperX Pulsefire Haste" };
  const raw = () => ({ device, readStatus: async () => status({ brand: "HyperX", ui: { family: "hyperx" }, supportedPollingRates: [500, 1000] }), setPollingRate: async () => {} });
  const c = wrapMouse(raw());
  expect((await c.readStatus()).pollingRateHz).toBe(1000);
  await c.setPollingRate!(500);
  expect(await c.readStatus()).toMatchObject({ pollingRateHz: 500, unread: ["polling"] });
  expect((await wrapMouse(raw()).readStatus()).pollingRateHz).toBe(500);
});
