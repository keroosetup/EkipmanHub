import { beforeEach, expect, test, vi } from "vitest";
import type { RawHid } from "../src/core/types";
const box = vi.hoisted(() => ({ open: 0, made: 0, asleep: false, slow: 0, lights: [] as string[] }));
vi.mock("../src/adapters/registry", () => ({
  brandHasDriver: () => false,
  resolveDriver: async (d: { demo?: boolean }) => { if (d.demo) return null; box.made++; let on = false; return { kind: "mouse", client: { setLighting: async (l: { mode: string }) => { await new Promise((r) => setTimeout(r, 20)); box.lights.push(l.mode); },
    open: async () => { on = true; box.open++; }, close: async () => { if (on) { on = false; box.open--; } },
    readStatus: async () => { await new Promise((r) => setTimeout(r, box.slow)); if (box.asleep) throw new Error("yanıt yok"); return { name: "Test", firmware: [], online: true, connection: null, batteryPercent: 50, charging: false, dpi: 800, pollingRateHz: 1000, pollingRates: [], lod: null, lods: [], lighting: { modes: ["A", "B", "C", "D"], mode: box.lights.at(-1) ?? "A", color: null } }; } } }; },
}));
const { applySetting, connect, setSite, start, useHub } = await import("../src/core/store");
const raw: RawHid[] = [{ vendorId: 0x36a7, productId: 0xa887, product: "Mouse", usagePage: 1, usage: 2, interface: 0, path: "p" } as RawHid];
let push: (l: RawHid[]) => void = () => {}; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), ID = "36a7:a887:";
vi.stubGlobal("window", { uph: { language() {}, onUpdate() {}, updateInfo: async () => ({ version: "1.0.0", now: { state: "idle" }, store: false }), onHidChanged: (f: typeof push) => { push = f; }, listHid: async () => ({ devices: [], error: null }), products: async () => [], onProducts() {}, onFront() {}, onSoundEnd() {}, onSoundInfo() {}, battery() {}, gate: async () => true } });
await start();
beforeEach(async () => { box.asleep = false; box.slow = 0; push([]); await wait(20); box.open = box.made = 0; });

test("uyuyan mouse tekrar tekrar denenince açık bağlantı birikmez", async () => {
  box.asleep = true; push(raw); await wait(20); expect(useHub.getState().sessions[ID]?.error).toBe("yanıt yok");
  for (let i = 0; i < 5; i++) await connect(ID, true); expect(box.made).toBe(6); expect(box.open).toBe(0);
  box.asleep = false; await connect(ID, true); expect(box.open).toBe(1); expect(useHub.getState().sessions[ID]?.status?.name).toBe("Test");
});
test("bağlanırken çıkarılıp yeniden takılan cihaz kendiliğinden bağlanır", async () => {
  box.slow = 60; push(raw); await wait(20); push([]); await wait(5); push(raw); await wait(200);
  expect(useHub.getState().sessions[ID]?.client).toBeTruthy(); expect(box.open).toBe(1);
});
test("üretici sayfası açılırken yarım kalan bağlantı kapanır, sayfa kapanınca geri gelir", async () => {
  box.slow = 60; push(raw); await wait(20); await setSite(ID); expect(box.open).toBe(0); expect(useHub.getState().sessions[ID]).toBeUndefined();
  await setSite(null); await wait(120); expect(box.open).toBe(1);
});
test("uyuyan cihazın bilinen adı alıcının genel adıyla ezilmez", async () => {
  push(raw); await wait(20); const name = () => useHub.getState().known.find((k) => k.key === `${0x36a7}:${0xa887}`)?.name; expect(name()).toBe("WLMouse Beast X 4K");
  push([]); box.asleep = true; push(raw); await wait(20); expect(name()).toBe("WLMouse Beast X 4K");
});
test("ışık modları hızlı değiştirilince aradakiler atlanır, son seçilen kalır", async () => {
  push(raw); await wait(20); const now = useHub.getState().sessions[ID]!.status as { lighting: object }; box.lights.length = 0;
  const all = await Promise.all(["B", "C", "D"].map((mode) => applySetting(ID, "lighting", { ...now.lighting, mode }))); expect(all).toEqual([true, true, true]);
  expect(box.lights.at(-1)).toBe("D"); expect(box.lights.length).toBeLessThan(3); expect(useHub.getState().sessions[ID]!.outcomes.lighting).toEqual({ state: "verified" });
});
