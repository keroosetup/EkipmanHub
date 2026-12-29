import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Light, MouseState, RawHid } from "../src/shared/types";
import { fakeDesktop, wait } from "./fake-desktop";

/* Oturum motoru: uyuyan, çıkarılan, takılan, yanıt vermeyen ve üretici sayfasına bırakılan cihazlar. */
const box = vi.hoisted(() => ({ open: 0, made: 0, asleep: false, frozen: false, slow: 0, refuses: false, lights: [] as string[], rates: [] as number[] }));
vi.mock("../src/drivers/registry", () => ({
  resolveDriver: async (device: { demo?: boolean }) => {
    if (device.demo) return null;
    box.made++;
    let on = false;
    const state = (): Partial<MouseState> => ({
      name: "Test",
      firmware: [],
      online: true,
      connection: null,
      batteryPercent: 50,
      charging: false,
      dpi: 800,
      pollingRateHz: box.rates.at(-1) ?? 1000,
      pollingRates: [500, 1000],
      lod: null,
      lods: [],
      lighting: { modes: ["A", "B", "C", "D"], mode: box.lights.at(-1) ?? "A", color: null },
    });
    const client = {
      open: async () => {
        on = true;
        box.open++;
      },
      close: async () => {
        if (on) box.open--;
        on = false;
      },
      readStatus: async () => {
        await wait(box.slow);
        if (box.frozen) await new Promise(() => undefined);
        if (box.asleep) throw new Error("Timed out waiting for a reply from the mouse");
        return state();
      },
      setPollingRate: async (hz: number) => {
        if (box.frozen) await new Promise(() => undefined);
        if (!box.refuses) box.rates.push(hz);
      },
      setLighting: async (l: Light) => {
        await wait(20);
        box.lights.push(l.mode ?? "");
      },
    };
    return { kind: "mouse", client };
  },
}));
const desktop = fakeDesktop();
const { applySetting, connect, setSite, retryFailed } = await import("../src/state/sessions");
const { useHub } = await import("../src/state/hub");
const { start } = await import("../src/state/start");
const ID = "36a7:a887:";
const RAW: RawHid[] = [{ vendorId: 0x36a7, productId: 0xa887, product: "Mouse", usagePage: 1, usage: 2, interface: 0, path: "p" }];
const plug = (): void => desktop.emit("hid:changed", [...RAW]);
const unplug = (): void => desktop.emit("hid:changed", []);
const session = () => useHub.getState().sessions[ID];
const mouse = (): MouseState => session()?.status as MouseState;
await start();
beforeEach(async () => {
  Object.assign(box, { asleep: false, frozen: false, slow: 0, refuses: false, lights: [], rates: [] });
  unplug();
  await wait(20);
  Object.assign(box, { open: 0, made: 0 });
});
afterEach(() => vi.useRealTimers());

test("uyuyan mouse tekrar tekrar denenince açık bağlantı birikmez, uyanınca bağlanır", async () => {
  box.asleep = true;
  plug();
  await wait(20);
  expect(session()?.error).toContain("Cihaz yanıt vermiyor");
  for (let i = 0; i < 5; i++) await connect(ID, true);
  expect([box.made, box.open]).toEqual([6, 0]);
  box.asleep = false;
  retryFailed();
  await wait(20);
  expect(box.open).toBe(1);
  expect(session()?.status?.name).toBe("Test");
});
test("bağlanırken çıkarılıp yeniden takılan cihaz kendiliğinden bağlanır", async () => {
  box.slow = 60;
  plug();
  await wait(20);
  unplug();
  await wait(5);
  plug();
  await wait(200);
  expect(session()?.client).toBeTruthy();
  expect(box.open).toBe(1);
});
test("üretici sayfası açılırken yarım kalan bağlantı kapanır, sayfa kapanınca geri gelir", async () => {
  box.slow = 60;
  plug();
  await wait(20);
  await setSite(ID);
  expect(box.open).toBe(0);
  expect(session()).toBeUndefined();
  await connect(ID, true);
  expect(box.open).toBe(0);
  await setSite(null);
  await wait(120);
  expect(box.open).toBe(1);
});
test("uyuyan cihazın bilinen adı alıcının genel adıyla ezilmez", async () => {
  const name = (): string | undefined => useHub.getState().known.find((k) => k.key === `${0x36a7}:${0xa887}`)?.name;
  plug();
  await wait(20);
  expect(name()).toBe("WLMouse Beast X 4K");
  unplug();
  box.asleep = true;
  plug();
  await wait(20);
  expect(name()).toBe("WLMouse Beast X 4K");
});
test("ışık modları hızlı değiştirilince aradakiler atlanır, son seçilen kalır", async () => {
  plug();
  await wait(20);
  const { lighting } = mouse();
  const all = await Promise.all(["B", "C", "D"].map((mode) => applySetting(ID, "lighting", { ...lighting, mode })));
  expect(all).toEqual([true, true, true]);
  expect(box.lights.at(-1)).toBe("D");
  expect(box.lights.length).toBeLessThan(3);
  expect(session()?.outcomes.lighting).toEqual({ state: "verified" });
});
test("cihaz bağlı değilken yazılan ayar 'Yazılıyor…'da kalmaz", async () => {
  box.asleep = true;
  plug();
  await wait(20);
  expect(await applySetting(ID, "polling", 500)).toBe(false);
  expect(session()?.outcomes.polling).toEqual({ state: "error", message: "Cihaz bağlı değil." });
});
test("yazarken yanıt kesilirse iş sonsuza dek beklemez, sıradaki ayar yazılabilir", async () => {
  plug();
  await wait(20);
  vi.useFakeTimers();
  box.frozen = true;
  const stuck = applySetting(ID, "polling", 500);
  await vi.advanceTimersByTimeAsync(100_000);
  expect(await stuck).toBe(false);
  expect(session()?.outcomes.polling).toMatchObject({ state: "error" });
  box.frozen = false;
  const next = applySetting(ID, "polling", 500);
  await vi.advanceTimersByTimeAsync(1000);
  expect(await next).toBe(true);
});
test("bağlanırken yanıt gelmezse 60 saniyede bırakılır, bağlantı açık kalmaz", async () => {
  vi.useFakeTimers();
  box.frozen = true;
  plug();
  await vi.advanceTimersByTimeAsync(61_000);
  expect(session()).toMatchObject({ loading: false, client: null });
  expect(session()?.error).toBeTruthy();
  expect(box.open).toBe(0);
});
test("cihaz değeri kabul etmezse 'doğrulandı' denmez, ekranda gerçek değer kalır", async () => {
  plug();
  await wait(20);
  box.refuses = true;
  expect(await applySetting(ID, "polling", 500)).toBe(false);
  expect(session()?.outcomes.polling).toEqual({ state: "mismatch", got: "1000" });
  expect(mouse().pollingRateHz).toBe(1000);
});
test("çıkarılan cihazın yazması ve oturumu geride kalmaz", async () => {
  plug();
  await wait(20);
  const { lighting } = mouse();
  const job = applySetting(ID, "lighting", { ...lighting, mode: "B" });
  unplug();
  await job;
  expect(session()).toBeUndefined();
  expect(box.open).toBe(0);
});
