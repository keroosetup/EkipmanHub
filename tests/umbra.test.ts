import { beforeEach, expect, test, vi } from "vitest";
import { command, frameOf, frameTime, packets, PLAIN_LIGHT, PORTS, portColors } from "../src/lights/umbra";
import { fakeDesktop } from "./fake-desktop";
// @ts-expect-error tarayıcı denemesiyle ortak düz JS dosyası
import { makeUmbra } from "./sanal-umbra";

const hex = (d: Uint8Array): string => [...d].map((b) => b.toString(16).padStart(2, "0")).join(" ").replace(/( 00)+$/, "");
const ten = (change = {}) => Array.from({ length: PORTS }, () => ({ ...PLAIN_LIGHT, brightness: 100, ...change }));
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
  const { world, scan, setLights, useUmbra } = await plug();
  setLights(ten().map((l, i) => ({ ...l, color: i === 3 ? "#ff0000" : "#0000ff" })));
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
  const { world, setFan, setLights } = await plug();
  setFan(40);
  await vi.advanceTimersByTimeAsync(50);
  expect(world.log.slice(2)).toEqual(["fb 64", "08 01", "fb 28"]);
  setFan(5);
  await vi.advanceTimersByTimeAsync(50);
  expect(world.fan).toBe(30);
  // Işık yönetimi alınınca hub yeniden bağlanır ve fan seçimi geri yazılır.
  setLights(ten());
  await vi.advanceTimersByTimeAsync(4000);
  expect([world.fanSoftware, world.fan]).toEqual([true, 30]);
  setFan("board");
  await vi.advanceTimersByTimeAsync(50);
  expect(world.fanSoftware).toBe(false);
  expect(world.errors).toEqual([]);
});
test("efekt sürer, durdurulunca biter; saklanan seçim açılışta uygulanır", async () => {
  const first = await plug();
  first.setLights(ten({ effect: "rainbow" }));
  await vi.advanceTimersByTimeAsync(6000);
  const n = first.world.frames;
  expect(n).toBeGreaterThan(40);
  first.setLights(ten({ effect: "off" }));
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
  const { world, setLights, retryUmbra, showPort, useUmbra } = await plug();
  setLights(ten({ color: "#0000ff" }));
  await vi.advanceTimersByTimeAsync(4000);
  world.silent = true; world.dead = true;
  setLights(ten({ color: "#ff0000" }));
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
  expect(frameOf(ten(), [2, 0, 3], 0)).toHaveLength(5);
  expect([frameTime([10]), frameTime(Array(10).fill(100))]).toEqual([50, 152]);
});
