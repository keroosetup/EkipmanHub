import { wrapMouse } from "../src/drivers/mouse";
import { type MouseState } from "../src/shared/types";
import { MOUSE_SETTINGS } from "../src/state/settings/mouse";
import { fitZoom, pickFrames, place, CROP } from "../src/tools/dongle-image";
import { expect, test } from "vitest";

const base = {
  brand: "Test",
  name: "Mouse",
  ui: {},
  batteryPercent: 80,
  batteryState: "Discharging",
  connectionType: "Wireless",
  dpi: 800,
  pollingRateHz: 1000,
  supportedPollingRates: [1000],
  liftOffDistance: null,
  firmware: [],
};
const zone = (o: object) => ({
  zone: "Logo",
  modes: ["Off", "Static", "Breathing dual"],
  mode: "Static",
  color: "#ff0000",
  color2: "#0000ff",
  colorModes: ["Static"],
  dualColorModes: ["Breathing dual"],
  reactiveModes: [],
  speeds: [],
  speed: null,
  brightness: 50,
  ...o,
});
const make = (st: object, methods: object) => wrapMouse({ readStatus: async () => ({ ...base, ...st }), ...methods });
test("alıcı ışığı: her markanın yolu ortak biçime çevrilir ve geri yazılır", async () => {
  const log: unknown[] = [],
    w =
      (n: string) =>
      async (...a: unknown[]) => {
        log.push([n, ...a]);
      };
  const am = make(
    { lightingZones: [zone({}), zone({ zone: "Receiver", modes: ["Off", "Static", "Breathing single"], colorModes: ["Static", "Breathing single"], dualColorModes: [] })] },
    { setLighting: w("isik") },
  );
  let s = await am.readStatus();
  expect(s.dongleLight).toMatchObject({ modes: ["Kapalı", "Sabit", "Nefes alma"], mode: "Sabit", color: "#ff0000" });
  expect(s.lighting).toMatchObject({ mode: "Sabit", dualColorModes: ["İki renkli nefes"] });
  await am.setDongleLight!({ ...s.dongleLight!, mode: "Nefes alma", color: "#00ff00" });
  expect(log.at(-1)).toMatchObject(["isik", { zone: "Receiver", mode: "Breathing single", color: "#00ff00" }]);
  const luna = make({ lunafury: { receiverLightMode: 6 } }, { setLunaFuryReceiverLightMode: w("luna") });
  s = await luna.readStatus();
  expect(s.dongleLight?.mode).toBe("Pil durumu");
  await luna.setDongleLight!({ ...s.dongleLight!, mode: "Dalga" });
  expect(log.at(-1)).toEqual(["luna", 2]);
  const led = make({ dongleLedEnabled: true }, { setDongleLed: w("led") });
  s = await led.readStatus();
  expect(s.dongleLight).toMatchObject({ modes: ["Kapalı", "Açık"], mode: "Açık" });
  await led.setDongleLight!({ ...s.dongleLight!, mode: "Kapalı" });
  expect(log.at(-1)).toEqual(["led", false]);
  const atk = make({ atkDongleLight: 1 }, { setDongleLight: w("atk") });
  s = await atk.readStatus();
  await atk.setDongleLight!({ ...s.dongleLight!, mode: "Yalnızca düşük pil" });
  expect(log.at(-1)).toEqual(["atk", 3]);
  const fin = make(
    { finalmouseDongleLedMode: 2, finalmouseIsSlx: true, finalmouseIndicatorColor: { r: 255, g: 0, b: 0 }, finalmouseLedBrightness: 255 },
    { setDongleLedMode: w("mod"), setIndicatorColor: w("renk"), setLedBrightness: w("parlak") },
  );
  s = await fin.readStatus();
  expect(s.dongleLight).toMatchObject({ mode: "Seçtiğin renk", color: "#ff0000", brightness: 100 });
  log.length = 0;
  await fin.setDongleLight!({ ...s.dongleLight!, color: "#0000ff", brightness: 50 });
  expect(log).toEqual([
    ["renk", 0, 0, 255],
    ["parlak", 128],
  ]);
  const lamps = make({ receiverLedModes: [1, 2, 3] }, { setReceiverLedModes: w("uclu") });
  s = await lamps.readStatus();
  expect(MOUSE_SETTINGS.dongleLamps.can(lamps, s)).toBe(true);
  expect(MOUSE_SETTINGS.dongleLamps.check([1, 2, 9], s)).toBeTruthy();
  await lamps.setDongleLamps!([0, 0, 0]);
  expect(log.at(-1)).toEqual(["uclu", [0, 0, 0]]);
  expect((await make({}, {}).readStatus()).dongleLight).toBeNull();
});
test("çok bölgeli mouse ışığı: yalnızca değişen bölge yazılır, geri bildirmeyen cihaz işaretlenir", async () => {
  const log: { zone: string; mode: string }[] = [],
    c = make(
      { lightingZones: [zone({ writeOnly: true }), zone({ zone: "Scroll wheel", writeOnly: true, mode: null })] },
      {
        setLighting: async (l: never) => {
          log.push(l);
        },
      },
    ),
    s = await c.readStatus();
  expect(s.zones!.map((z) => [z.zone, z.blind])).toEqual([
    ["Logo", true],
    ["Tekerlek", true],
  ]);
  expect(s.lighting).toBeNull();
  const v = [{ ...s.zones![1]!, mode: "Sabit" }];
  expect(MOUSE_SETTINGS.zones.check(v, s)).toBeNull();
  await MOUSE_SETTINGS.zones.write(c, v, s);
  expect(log.map((l) => [l.zone, l.mode])).toEqual([["Scroll wheel", "Static"]]);
  expect(MOUSE_SETTINGS.zones.check([{ ...v[0]!, zone: "Yok" }], s)).toBeTruthy();
});
test("ekranlı alıcı: yalnızca değişen ayar yazılır, resimler sürücüye verilir", async () => {
  const log: unknown[] = [],
    w =
      (n: string) =>
      async (...a: unknown[]) => {
        log.push([n, ...a]);
      },
    screen = { enabled: true, defaultScreen: "mouse-stats", doubleTapEnabled: false, width: 320, height: 170, hasHighSpeedChannel: true };
  const c = make(
      { wlmouse: { dongleScreen: screen } },
      {
        setDongleScreenEnabled: w("ekran"),
        setDongleDefaultScreen: w("sayfa"),
        setDongleDoubleTap: w("dokunma"),
        uploadDongleImages: w("resim"),
        readDongleImages: async () => [],
        deleteDongleImages: w("sil"),
      },
    ),
    s: MouseState = await c.readStatus();
  expect(s.dongleScreen).toMatchObject({ enabled: true, home: "mouse-stats", width: 320, slots: 6 });
  await c.setDongleScreen!({ ...s.dongleScreen!, home: "media" });
  expect(log).toEqual([["sayfa", "media"]]);
  await c.writeDongleImages!([]);
  expect(log.at(-1)![0 as never]).toBe("resim");
});
test("ekran resmi: doldurma, sığdırma, kaydırma ve kare seçimi", () => {
  expect(place(640, 640, 320, 170, CROP)).toEqual({ x: 0, y: -75, w: 320, h: 320 });
  expect(place(640, 640, 320, 170, { ...CROP, y: 1 }).y).toBe(0);
  expect(place(640, 640, 320, 170, { ...CROP, y: -1 }).y).toBe(-150);
  const z = fitZoom(640, 640, 320, 170),
    p = place(640, 640, 320, 170, { ...CROP, zoom: z });
  expect([Math.round(p.w), Math.round(p.h), Math.round(p.x)]).toEqual([170, 170, 75]);
  const f = pickFrames(Array(300).fill(40), 90);
  expect(f).toHaveLength(90);
  expect(f.reduce((n, x) => n + x.delay, 0)).toBe(12000);
  expect(pickFrames([100, 100], 90).map((x) => x.at)).toEqual([0, 1]);
});
