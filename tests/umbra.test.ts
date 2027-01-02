import { beforeEach, expect, test, vi } from "vitest";
import { command, EFFECTS, frameTime, packets, planColors, PLAIN_LIGHT, PORTS, portColors, type PortLight } from "../src/lights/umbra";
import { fakeDesktop } from "./fake-desktop";
// @ts-expect-error tarayıcı denemesiyle ortak düz JS dosyası
import { makeUmbra } from "./sanal-umbra";

const hex = (d: Uint8Array): string => [...d].map((b) => b.toString(16).padStart(2, "0")).join(" ").replace(/( 00)+$/, "");
const one = (change = {}): PortLight => ({ ...PLAIN_LIGHT, brightness: 100, ...change });
const ten = (change = {}) => Array.from({ length: PORTS }, () => one(change));
const EVERY = Array.from({ length: PORTS }, (_, i) => i);
beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  return () => void vi.useRealTimers();
});
async function plug(leds?: number[], saved?: object) {
  fakeDesktop();
  localStorage.removeItem("uph.umbra");
  if (saved) localStorage.setItem("uph.umbra", JSON.stringify(saved));
  const world = makeUmbra(leds);
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { hid: { getDevices: async () => [...world.devices] } } });
  const state = await import("../src/lights/umbra-state");
  const scan = async () => { const p = state.scanUmbra(); await vi.advanceTimersByTimeAsync(1200); await p; };
  await scan();
  return { world, scan, ...state };
}

test("komutlar belgedeki baytlarla birebir aynı", () => {
  expect(hex(command([0xfd, 0x01]))).toBe("52 42 07 00 fd 01 99");
  expect(hex(command([0x01, 0xff]))).toBe("52 42 07 00 01 ff 9b");
  const p = packets(Array.from({ length: 21 }, () => [1, 2, 3] as const));
  expect(p.map((x) => [...x.slice(0, 3)])).toEqual([[0x88, 2, 1], [0x88, 2, 2]]);
  expect([...p[1]!.slice(3, 9)]).toEqual([1, 2, 3, 0, 0, 0]);
});
test("hub okunur ama kullanıcı seçmeden hiçbir şey değişmez", async () => {
  const { world, useUmbra } = await plug();
  expect(useUmbra.getState().leds).toEqual([12, 12, 0, 16, 0, 0, 24, 0, 0, 30]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(world.log).toEqual(["00", "01 ff"]);
});
test("her port kendi rengini alır; hub yeniden bağlanınca devam eder, komut döngüye girmez", async () => {
  const { world, scan, setLight, useUmbra } = await plug();
  setLight("ports", one({ color: "#0000ff" }), EVERY);
  setLight("ports", one({ color: "#ff0000" }), [3]);
  await vi.advanceTimersByTimeAsync(4000);
  await scan();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(world.errors).toEqual([]);
  expect(world.log.filter((c: string) => c === "fd 01")).toHaveLength(1);
  expect(world.frame.slice(0, 24)).toEqual(Array(24).fill([0, 0, 255]));
  expect(world.frame.slice(24, 40)).toEqual(Array(16).fill([255, 0, 0]));
  expect(world.frames).toBe(5);
  expect(useUmbra.getState()).toMatchObject({ busy: false, failed: false });
});
test("fan hızı: önce tam hız, sonra istenen; 30'un altına inmez; anakarta geri verilir", async () => {
  const { world, setFan, setLight } = await plug();
  setFan(40);
  await vi.advanceTimersByTimeAsync(50);
  expect(world.log.slice(2)).toEqual(["fb 64", "08 01", "fb 28"]);
  setFan(5);
  await vi.advanceTimersByTimeAsync(50);
  expect(world.fan).toBe(30);
  // Işık yönetimi alınınca hub yeniden bağlanır ve fan seçimi geri yazılır.
  setLight("sync", one());
  await vi.advanceTimersByTimeAsync(4000);
  expect([world.fanSoftware, world.fan]).toEqual([true, 30]);
  setFan("board");
  await vi.advanceTimersByTimeAsync(50);
  expect(world.fanSoftware).toBe(false);
  expect(world.errors).toEqual([]);
});
test("efekt sürer, durdurulunca biter; saklanan seçim açılışta uygulanır", async () => {
  const first = await plug();
  first.setLight("sync", one({ effect: "rainbow" }));
  await vi.advanceTimersByTimeAsync(6000);
  const n = first.world.frames;
  expect(n).toBeGreaterThan(40);
  first.setLight("sync", one({ effect: "off" }));
  await vi.advanceTimersByTimeAsync(3000);
  expect(first.world.frames - n).toBeLessThanOrEqual(6);
  expect(first.world.frame.flat().every((v: number) => v === 0)).toBe(true);
  vi.resetModules();
  const second = await plug(undefined, { lights: ten({ color: "#00ff00" }), fan: 60 });
  await vi.advanceTimersByTimeAsync(4000);
  expect(second.world.frame[0]).toEqual([0, 255, 0]);
  expect([second.world.fanSoftware, second.world.fan]).toEqual([true, 60]);
});
test("hub koparsa hata yazar, yeniden denenince sürer; portu göster bitince eski renk gelir", async () => {
  const { world, setLight, retryUmbra, showPort, useUmbra } = await plug();
  setLight("sync", one({ color: "#0000ff" }));
  await vi.advanceTimersByTimeAsync(4000);
  world.silent = true; world.dead = true;
  setLight("sync", one({ color: "#ff0000" }));
  await vi.advanceTimersByTimeAsync(500);
  expect(useUmbra.getState().failed).toBe(true);
  world.silent = false; world.dead = false;
  retryUmbra();
  await vi.advanceTimersByTimeAsync(4000);
  expect(useUmbra.getState().failed).toBe(false);
  expect(world.frame[0]).toEqual([255, 0, 0]);
  showPort(0);
  const seen = new Set<string>();
  for (let i = 0; i < 30; i++) { await vi.advanceTimersByTimeAsync(60); seen.add(String(world.frame[0])); expect(world.frame[12]).toEqual([255, 0, 0]); }
  expect(seen.size).toBeGreaterThan(1);
  await vi.advanceTimersByTimeAsync(3000);
  expect(world.frame[0]).toEqual([255, 0, 0]);
  expect(world.errors).toEqual([]);
});
test("efekt renkleri ve hız sınırı", () => {
  const l = { ...PLAIN_LIGHT, brightness: 100 };
  expect(portColors({ ...l, effect: "rainbow" }, 3, 0)).toEqual([[255, 0, 0], [0, 255, 0], [0, 0, 255]]);
  expect(portColors({ ...l, effect: "chase" }, 8, 0)[0]).toEqual([255, 255, 255]);
  expect(portColors({ ...l, effect: "chase", reverse: true }, 8, 0)[7]).toEqual([255, 255, 255]);
  expect([frameTime([10]), frameTime(Array(10).fill(100))]).toEqual([50, 152]);
});
test("renk sürüklenirken hub'a aşırı yüklenilmez, son renk yazılır", async () => {
  const { world, setLight } = await plug([120, 120, 120, 120, 16, 16, 16, 8, 0, 0]);
  setLight("sync", one());
  await vi.advanceTimersByTimeAsync(4000);
  const before = world.frames;
  for (let i = 0; i < 100; i++) {
    setLight("sync", one({ color: `#0000${(i + 100).toString(16)}` }));
    await vi.advanceTimersByTimeAsync(10);
  }
  expect(world.frames - before).toBeGreaterThan(5);
  expect(world.frames - before).toBeLessThanOrEqual(13);
  await vi.advanceTimersByTimeAsync(1000);
  expect(world.frame[535]).toEqual([0, 0, 199]);
  expect(world.errors).toEqual([]);
});

test("her efekt her an geçerli renk üretir ve hareketliler gerçekten değişir; flaş saniyede 2 kezden hızlı yanmaz", () => {
  for (const effect of EFFECTS) {
    const seen = new Set<string>();
    for (let ms = 0; ms < 8000; ms += 50) {
      const c = portColors(one({ effect, color: "#ff8800" }), 24, ms);
      expect(c.flat().every((v) => Number.isInteger(v) && v >= 0 && v <= 255), effect).toBe(true);
      seen.add(c.join());
    }
    if (effect === "still" || effect === "off") expect(seen.size).toBe(1);
    else expect(seen.size, effect).toBeGreaterThan(1);
  }
  let starts = 0;
  let was = false;
  for (let ms = 0; ms < 10_000; ms += 10) {
    const lit = (portColors(one({ effect: "flash", speed: 200 }), 1, ms)[0]?.[0] ?? 0) > 0;
    if (lit && !was) starts++;
    was = lit;
  }
  expect(starts).toBeLessThanOrEqual(21);
});
test("tek şerit: koşan ışık bir fandan ötekine geçer; ışık kapatılınca hepsi söner", () => {
  const plan = { on: true, mode: "merge" as const, sync: one(), merge: one({ effect: "chase" }), ports: ten() };
  const brightest = (ms: number) => planColors(plan, [10, 0, 10], ms).map((p) => Math.max(0, ...p.map((c) => c[0])));
  expect(brightest(1000)[0]).toBeGreaterThan(200);
  expect(brightest(1000)[2]).toBe(0);
  expect(brightest(3000)[2]).toBeGreaterThan(200);
  expect(brightest(3000)[0]).toBe(0);
  expect(planColors({ ...plan, on: false }, [10, 0, 10], 500).flat(2).every((v) => v === 0)).toBe(true);
});
