import { expect, test, vi } from "vitest";
import { fakeDesktop } from "./fake-desktop";

/* Sanal fan hub'ı: rapor düzeni microsoft/ArduinoHidForWindows örneğiyle aynıdır. */
type Item = [usages: number[], bits: number, constant?: boolean];
const REPORTS: [id: number, collection: number, items: Item[]][] = [
  [1, 0x02, [[[3], 16], [[4, 5, 6, 7, 8], 32]]],
  [2, 0x20, [[[0x21], 16]]],
  [3, 0x22, [[[0x21], 16], [[0x23, 0x24, 0x25, 0x27, 0x26], 32], [[0x28, 0x29, 0x2a, 0x2b, 0x2c, 0x2d], 8]]],
  [4, 0x50, [[[3], 8], [[0x55], 8], [Array(8).fill(0x21), 16], [Array(8).fill([0x51, 0x52, 0x53, 0x54]).flat(), 8]]],
  [5, 0x60, [[[0x55], 8], [[0x61, 0x62], 16], [[0x51, 0x52, 0x53, 0x54], 8]]],
  [6, 0x70, [[[0x71], 8]]],
];
const report = ([reportId, , items]: (typeof REPORTS)[number]) => ({ reportId, items: items.map(([usages, reportSize, isConstant = false]) => ({ usages: usages.map((u) => 0x590000 + u), reportSize, reportCount: usages.length, isConstant, isRange: false })) });
const nested = [{ usagePage: 0x59, usage: 1, featureReports: [], children: REPORTS.map((r) => ({ usagePage: 0x59, usage: r[1], featureReports: [report(r)], children: [] })) }];
/** Windows'ta tarayıcı alt bölümleri vermeyebilir: bütün raporlar üst bölümdedir. */
const flatOnes = [{ usagePage: 0x59, usage: 1, featureReports: REPORTS.map(report), children: [] }];
class Hub {
  opened = false;
  productName = "Deneme Fan Hub";
  sent: number[][] = [];
  broken = false;
  constructor(public collections: unknown[] = nested, private kind = 7, private lamps = 300, private levels = [255, 255, 255, 1]) {}
  async open() { this.opened = true; }
  async close() { this.opened = false; }
  async sendFeatureReport(id: number, data: Uint8Array) { if (this.broken) throw new Error("yazılamadı"); this.sent.push([id, ...data]); }
  async receiveFeatureReport(id: number) {
    const v = new DataView(new ArrayBuffer(id === 1 ? 23 : 29));
    v.setUint8(0, id);
    if (id === 1) { v.setUint16(1, this.lamps, true); v.setUint32(15, this.kind, true); v.setUint32(19, 33_000, true); }
    else this.levels.forEach((n, i) => v.setUint8(23 + i, n));
    return v;
  }
}
const asDevice = (h: Hub) => h as unknown as HIDDevice;

test("fan hub'ı tanınır, renk bütün lambalara standart raporla gider", async () => {
  const { LampArray, isLampArray } = await import("../src/lights/lamp-array");
  for (const collections of [nested, flatOnes]) {
    const hub = new Hub(collections);
    expect(isLampArray(asDevice(hub))).toBe(true);
    const a = (await LampArray.open(asDevice(hub)))!;
    expect([a.lamps, a.kind, a.rest, a.inCase]).toEqual([300, 7, 33, true]);
    expect(hub.sent).toEqual([[2, 0, 0]]);
    await a.setOwn(false);
    await a.paint([255, 128, 0]);
    // bitti işareti, 0. lambadan 299. lambaya, kırmızı, yeşil, mavi, yoğunluk
    expect(hub.sent.slice(1)).toEqual([[6, 0], [5, 1, 0, 0, 43, 1, 255, 128, 0, 1]]);
  }
});
test("az kademeli ışıkta renk ölçeklenir; klavye ve mouse kasa sayılmaz; eksik standarda yazılmaz", async () => {
  const { LampArray } = await import("../src/lights/lamp-array");
  const poor = new Hub(nested, 4, 8, [15, 15, 15, 100]);
  const a = (await LampArray.open(asDevice(poor)))!;
  await a.paint([255, 128, 0]);
  expect(poor.sent.at(-1)).toEqual([5, 1, 0, 0, 7, 0, 15, 8, 0, 100]);
  expect((await LampArray.open(asDevice(new Hub(nested, 1))))!.inCase).toBe(false);
  const missing = new Hub([{ ...nested[0], children: nested[0]!.children.filter((c) => c.usage !== 0x60) }]);
  expect(await LampArray.open(asDevice(missing))).toBeNull();
  expect(missing.sent).toEqual([]);
});
test("kullanıcı seçmeden hiçbir şey yazılmaz; seçim sonradan takılan parçaya da uygulanır; efekt durur", async () => {
  fakeDesktop();
  vi.useFakeTimers();
  const { scanCase, setCaseLight, useCase } = await import("../src/lights/case-lights");
  const list = [new Hub()];
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { hid: { getDevices: async () => list } } });
  await scanCase();
  expect(useCase.getState().found).toEqual([{ name: "Deneme Fan Hub", lamps: 300 }]);
  expect(list[0]!.sent).toEqual([[2, 0, 0]]);
  setCaseLight({ mode: "still", color: "#ff0000", brightness: 50 });
  await vi.advanceTimersByTimeAsync(500);
  expect(list[0]!.sent.slice(1)).toEqual([[6, 0], [5, 1, 0, 0, 43, 1, 128, 0, 0, 1]]);
  list.push(new Hub());
  await scanCase();
  await vi.advanceTimersByTimeAsync(10);
  expect(list[1]!.sent.at(-1)).toEqual([5, 1, 0, 0, 43, 1, 128, 0, 0, 1]);
  setCaseLight({ mode: "cycle" });
  await vi.advanceTimersByTimeAsync(1000);
  const during = list[0]!.sent.length;
  expect(during).toBeGreaterThan(12);
  setCaseLight({ mode: "own" });
  await vi.advanceTimersByTimeAsync(1000);
  expect(list[0]!.sent.at(-1)).toEqual([6, 1]);
  expect(list[0]!.sent.length).toBeLessThanOrEqual(during + 2);
  list[0]!.broken = true;
  setCaseLight({ mode: "off" });
  await vi.advanceTimersByTimeAsync(50);
  expect(useCase.getState().failed).toBe(true);
  expect(list[1]!.sent.at(-1)).toEqual([5, 1, 0, 0, 43, 1, 0, 0, 0, 0]);
  vi.useRealTimers();
});
test("renk geçişi ana renklerden geçer, nefes hiç aniden sıçramaz", async () => {
  const { colorAt } = await import("../src/lights/case-lights");
  const at = (mode: "cycle" | "breathe", ms: number) => colorAt({ mode, color: "#ffffff", brightness: 100 }, ms);
  expect([0, 4000, 8000].map((t) => at("cycle", t))).toEqual([[255, 0, 0], [0, 255, 0], [0, 0, 255]]);
  for (let t = 0; t < 12_000; t += 66) for (const m of ["cycle", "breathe"] as const) expect(Math.max(...at(m, t).map((v, i) => Math.abs(v - at(m, t + 66)[i]!)))).toBeLessThan(20);
});
