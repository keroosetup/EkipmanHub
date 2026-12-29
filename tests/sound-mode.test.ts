import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Sync, WindowsHelper } from "../electron/sound/helper";
import { SoundMode, type Way } from "../electron/sound/mode";

/** Sahte Windows ve sahte ekran: hangi yoldan ses geldiği elle belirlenir. */
function make({ works = ["loopbackWithoutChrome", "loopback"], audible = works }: { works?: readonly Way[]; audible?: readonly Way[] } = {}) {
  const log: string[] = [];
  const helper = { peak: 0.5, reach: 0.1, good: "ok" as Sync, problem: null as string | null };
  let way: Way | null = null;
  const windows = Object.assign(helper, {
    route: async () => {
      log.push("aç");
      return helper.problem;
    },
    unroute: async (restore = true) => {
      log.push(`kapat ${restore}`);
    },
    sync: async () => helper.good,
  });
  const mode = new SoundMode(windows as unknown as WindowsHelper, {
    capture: async (next) => {
      log.push(next);
      if (!works.includes(next)) return false;
      way = next;
      return true;
    },
    hears: async () => !!way && audible.includes(way),
    flow: (state) => log.push(`ses ${state}`),
    end: (why) => log.push(`bitti ${why}`),
  });
  return { mode, log, helper };
}
const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("ses gelince kulaklığa ulaştığı bir kez söylenir", async () => {
  const { mode, log } = make();
  expect(await mode.start("K", () => "olmadı")).toBeNull();
  expect(mode.on).toBe(true);
  await pass(10_000);
  expect(log).toEqual(["aç", "loopbackWithoutChrome", "ses wait", "ses ok"]);
  await mode.stop();
  await pass(5000);
  expect(log.at(-1)).toBe("kapat true");
  expect(mode.on).toBe(false);
});
test("ses alınıyor ama kulaklıktan geçmiyorsa söylenir", async () => {
  const { mode, log, helper } = make();
  helper.reach = 0;
  await mode.start("K", () => "olmadı");
  await pass(10_000);
  expect(log.at(-1)).toBe("ses lost");
  await mode.stop();
});
test("ilk yol sessizse ikincisine geçilir, o da sessizse mod biter", async () => {
  const second = make({ audible: ["loopback"] });
  await second.mode.start("K", () => "olmadı");
  await pass(10_000);
  expect(second.log).toEqual(["aç", "loopbackWithoutChrome", "ses wait", "loopback", "ses ok"]);
  const none = make({ audible: [] });
  await none.mode.start("K", () => "olmadı");
  await pass(20_000);
  expect(none.log.filter((x) => x === "bitti silent")).toHaveLength(1);
});
test("hiç ses çalmıyorken sessizlik sorun sayılmaz", async () => {
  const { mode, log, helper } = make({ audible: [] });
  helper.peak = 0;
  await mode.start("K", () => "olmadı");
  await pass(60_000);
  expect(log).toEqual(["aç", "loopbackWithoutChrome", "ses wait"]);
  await mode.stop();
});
test("Windows'ta başka çıkış seçilince bir kez haber verilir", async () => {
  const { mode, log, helper } = make();
  await mode.start("K", () => "olmadı");
  helper.good = "moved";
  await pass(5000);
  expect(log.filter((x) => x === "bitti moved")).toHaveLength(1);
});
test("ses yardımcısı kapanırsa mod biter, nedeni çıkış değişimi sanılmaz", async () => {
  const { mode, log, helper } = make();
  await mode.start("K", () => "olmadı");
  helper.good = "lost";
  await pass(5000);
  expect(log.filter((x) => x.startsWith("bitti"))).toEqual(["bitti lost"]);
});
test("hiçbir yol açılmazsa Windows eski haline döner ve neden yazılır", async () => {
  const { mode, log } = make({ works: [] });
  expect(await mode.start("K", () => "olmadı")).toBe("olmadı");
  expect(log).toEqual(["aç", "loopbackWithoutChrome", "loopback", "kapat true"]);
  expect(mode.on).toBe(false);
  const refused = make();
  refused.helper.problem = "izin yok";
  expect(await refused.mode.start("K", () => "olmadı")).toBe("izin yok");
  expect(refused.log).toEqual(["aç"]);
});
