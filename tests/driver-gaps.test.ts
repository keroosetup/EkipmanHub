import { expect, test } from "vitest";
import { Library } from "../src/drivers/library";
import { lightBridge } from "../src/drivers/light-bridges";
import { wrapMouse } from "../src/drivers/mouse";
import type { MouseState } from "../src/shared/types";
import type { LiveSession } from "../src/state/hub";
import { offersNothing } from "../src/state/sessions";
import { MOUSE_SETTINGS } from "../src/state/settings/mouse";
import { fakeDesktop } from "./fake-desktop";

fakeDesktop();
const editor = { dpiStageEditor: { maxStages: 6, minDpi: 50, maxDpi: 26000, stepDpi: 50 } };
const base = { brand: "X", name: "X Mouse", ui: editor, batteryPercent: null, batteryState: "Unknown", connectionType: "Wired", dpi: 800, pollingRateHz: 1000, liftOffDistance: null, firmware: [] };
const device = { vendorId: 1, productId: 2, productName: "X" };
/** Çağrılan her yöntemi sırasıyla yazan sahte sürücü. */
function driver(st: object, names: readonly string[], extra: object = {}) {
  const log: unknown[][] = [];
  const methods = Object.fromEntries(names.map((n) => [n, async (...a: unknown[]) => void log.push([n, ...a])]));
  return { log, client: wrapMouse({ device, readStatus: async () => ({ ...base, ...st }), ...methods, ...extra }) };
}
const stages = { dpiStages: [400, 800], activeDpiStage: 0 };

test("X ve Y ayrı DPI: sürücü ikisini birlikte yazabiliyorsa öyle yazılır, yazamıyorsa seçenek çıkmaz", async () => {
  const wanted = [
    { x: 400, y: 1600 },
    { x: 800, y: 800 },
  ];
  const write = async (st: object, names: string[]) => {
    const { log, client } = driver({ ...stages, dpiStagesY: [400, 1600], supportsSeparateDpiAxes: true, ...st }, names);
    const s = await client.readStatus();
    await client.setDpiStages!(wanted);
    return { log, separate: s.separateAxes };
  };
  expect(await write({}, ["setDpiStageValue", "setDpiStageAxes"])).toEqual({ separate: true, log: [["setDpiStageAxes", 0, 400, 1600], ["setDpiStageAxes", 1, 800, 800]] });
  expect(await write({ lunafury: {} }, ["setDpiStageValue", "setLunaFuryDpiStageAxes"])).toEqual({ separate: true, log: [["setLunaFuryDpiStageAxes", 0, 400, 1600], ["setLunaFuryDpiStageAxes", 1, 800, 800]] });
  expect(await write({}, ["setDpiStageValue", "setSeparateDpiAxes"])).toEqual({ separate: true, log: [["setDpiStageValue", 0, 400, 1600], ["setDpiStageValue", 1, 800, 800]] });
  // ASUS'ta üçüncü değer renktir: Y oraya hiç gitmez.
  const other = await write({}, ["setDpiStageValue"]);
  expect(other.separate).toBe(false);
  expect(other.log.every((x) => x.length === 3)).toBe(true);
  // Razer Y'yi tabloda bildirmez.
  expect((await write({ dpiStagesY: undefined }, ["setDpiStageValue"])).separate).toBe(false);
  // Tek DPI'lı mouse'ta ikisi setDpi ile birlikte gider.
  const one = driver({ supportsSeparateDpiAxes: true, dpiY: 800 }, ["setDpi"]);
  expect((await one.client.readStatus()).separateAxes).toBe(true);
  await one.client.setDpiStages!([{ x: 400, y: 1600 }]);
  expect(one.log).toEqual([["setDpi", 400, 1600]]);
  // Endgame Gear iki eksene hep aynı değeri yazar.
  expect((await driver({ supportsSeparateDpiAxes: true, dpiY: 800, brand: "Endgame Gear" }, ["setDpi"]).client.readStatus()).separateAxes).toBe(false);
});

test("modelini ilk okumada tanıyan sürücünün ayarları da görünür", async () => {
  const log: unknown[] = [];
  const raw: Record<string, unknown> = { device };
  raw.readStatus = async () => {
    raw.setPollingRate = async (hz: number) => void log.push(hz);
    raw.setSleepTimeout = async (s: number) => void log.push(s);
    raw.setLighting = async () => {};
    return { ...base, sleepTimeout: 60, supportedPollingRates: [500, 1000] };
  };
  const c = wrapMouse(raw);
  expect(c.setPollingRate).toBe(undefined);
  const s = await c.readStatus();
  expect(MOUSE_SETTINGS.polling.can(c, s) && MOUSE_SETTINGS.sleep.can(c, s) && !!c.setLighting).toBe(true);
  await c.setPollingRate!(500);
  await c.setSleep!(120);
  expect(log).toEqual([500, 120]);
});

test("kaldırma mesafesi: Finalmouse Starlight X milimetreyle, Scyrox V8S ölçekle yazılır", async () => {
  const x = driver({ finalmouseIsSlx: true, liftOffDistance: "Medium", supportedLiftOffDistances: ["Medium", "High"] }, ["setLiftOffDistance", "setPawLodMm"]);
  await x.client.readStatus();
  await x.client.setLod!("High");
  await x.client.setLod!("Medium");
  expect(x.log).toEqual([["setPawLodMm", 2], ["setPawLodMm", 1]]);
  const v8s = driver({ ui: { family: "lamzu-atlantis" }, liftOffDistance: "Low", liftOffScale: { millimetresByCode: [0.7, 0.9, 1.2, 1.4, 1.6] } }, ["setLiftOffDistance", "setLiftOffScale"]);
  expect((await v8s.client.readStatus()).lods).toEqual(["Low", "Medium", "High"]);
  for (const lod of ["Low", "Medium", "High"] as const) await v8s.client.setLod!(lod);
  expect(v8s.log).toEqual([["setLiftOffScale", 1], ["setLiftOffScale", 3], ["setLiftOffScale", 5]]);
  const plain = driver({ liftOffDistance: "Low" }, ["setLiftOffDistance"]);
  await plain.client.readStatus();
  await plain.client.setLod!("High");
  expect(plain.log).toEqual([["setLiftOffDistance", "High"]]);
});

test("tuş görevlerini bildirmeyen mouse'ta fabrika listesi düzenlenemez", async () => {
  const buttons = { buttonMappings: { Left: "Left click" }, buttonOptions: ["Left click"] };
  const note = " the list shows factory defaults, not verified device bindings; the first remap requires confirmation to replace all unknown bindings.";
  expect((await driver({ ...buttons, ui: { statusNote: note } }, ["setButtonMapping"]).client.readStatus()).buttons).toBe(undefined);
  expect((await driver(buttons, ["setButtonMapping"]).client.readStatus()).buttons).toEqual({ Left: "Left click" });
});

test("geri okunmayan ayar 'olmadı' sayılmaz, yazılan değer gösterilir", async () => {
  const ms = { brand: "Microsoft", name: "Classic Intellimouse", dpi: 1600 };
  const first = driver(ms, ["setDpi"], { getDpiOptions: () => [400, 600, 3200] });
  expect(await first.client.readStatus()).toMatchObject({ unread: ["dpi"], dpiStages: [1600] });
  await first.client.setDpiStages!([{ x: 800, y: 800 }]);
  expect((await first.client.readStatus()).dpiStages).toEqual([800]);
  // Yeniden takılınca da hatırlanır.
  expect((await driver(ms, ["setDpi"], { getDpiOptions: () => [400, 600, 3200] }).client.readStatus()).dpiStages).toEqual([800]);

  // VXE R1 SE alıcısı üç ayarı anında uygular ama belleğine yazmaz.
  const r1 = { liftOffDistance: "Low", debounceMs: 4, angleSnapping: false };
  const methods = ["setLiftOffDistance", "setDebounceTime", "setAngleSnapping"];
  const live = driver(r1, methods, { usesR1LiveSettings: () => true }).client;
  await live.readStatus();
  await live.setLod!("High");
  await live.setDebounce!(8);
  await live.setAngleSnapping!(true);
  expect(await live.readStatus()).toMatchObject({ lod: "High", debounceMs: 8, angleSnapping: true, unread: ["lod", "debounce", "angleSnapping"] });
  const stored = driver(r1, methods, { usesR1LiveSettings: () => false }).client;
  await stored.setLod!("High");
  const s: MouseState = await stored.readStatus();
  expect([s.lod, s.unread]).toEqual(["Low", undefined]);
});

test("Fantech'e iki soru aynı anda sorulmaz", async () => {
  let asked = 0;
  const raw = {
    device,
    /** Mouse yalnızca son sorunun cevabını verir. */
    async sendCommand(cmd: number) {
      asked = cmd;
      await Promise.resolve();
      await Promise.resolve();
      return asked;
    },
    sendQuery: async () => {},
    readResponse: async () => {},
    getReportRate: async () => {},
    async readStatus() {
      const [dpi, hz] = await Promise.all([raw.sendCommand(800), raw.sendCommand(500)]);
      return { ...base, dpi, pollingRateHz: hz };
    },
  };
  expect(await wrapMouse(raw).readStatus()).toMatchObject({ dpi: 800, pollingRateHz: 500 });
});

test("klavyede aralık dışı bir ışık hızı kayıtlıysa ışık yine değişir", async () => {
  const sent: { main: { speed: number; effect: number } }[] = [];
  const main = { effect: 3, brightness: 50, speed: -6, direction: 0, rainbow: false, color: { r: 255, g: 0, b: 0 } };
  const lib = new Library({ setLighting: async (_: number, l: (typeof sent)[number]) => void sent.push(l) });
  const st = { lightingEffects: [{ id: "3", label: "Constant On" }, { id: "4", label: "Breath" }], mchose: { lighting: { main, side: main } } };
  const light = (await lightBridge(lib, st as never))!;
  expect(light.state.speed).toBe(0);
  await light.write({ ...light.state, mode: light.state.modes[1]! });
  expect(sent[0]!.main).toMatchObject({ speed: 0, effect: 4 });
});

test("ayar sunmayan sürücü ayırt edilir: genel ayarlar gösterilir; uyuyan mouse buna sayılmaz", async () => {
  const mouse = async (st: object, names: string[]) => {
    const { client } = driver(st, names);
    return { kind: "mouse", client, status: await client.readStatus() } as LiveSession;
  };
  expect(offersNothing(await mouse({ ui: {} }, []))).toBe(true);
  expect(offersNothing(await mouse({ ui: {}, supportedPollingRates: [500, 1000] }, ["setPollingRate"]))).toBe(false);
  expect(offersNothing(await mouse({ ui: { receiverOnly: true } }, []))).toBe(false);
  const status = { name: "X", firmware: [], connection: "Wired", online: true, matrix: null, travelLimits: { min: 0, max: 1, step: 1 }, rtLimits: { min: 0, max: 1, step: 1 } };
  const keyboard = (client: object) => ({ kind: "keyboard", client, status }) as unknown as LiveSession;
  expect(offersNothing(keyboard({}))).toBe(true);
  expect(offersNothing(keyboard({ readKeys: async () => ({}) }))).toBe(false);
  expect(offersNothing({ kind: "none", client: null, status: null } as LiveSession)).toBe(false);
});
