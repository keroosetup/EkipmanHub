import { writeFileSync } from "node:fs";
import { AtkHidClient } from "../node_modules/@openmouse/protocol/dist/drivers/atk/hid.js";
import { createSupportedClient } from "@openmouse/protocol/drivers";
import { atkCatalogSensorToSensor } from "../node_modules/@openmouse/protocol/dist/drivers/atk/products.js";
import { ATK_MOUSE_DEVICES } from "../node_modules/@openmouse/protocol/dist/drivers/atk/device-catalog.generated.js";
import { expect, test } from "vitest";
import { pickSession } from "../src/drivers/openmouse";
import type { MouseClient } from "../src/shared/types";
import { SanalMouse } from "./sanal-mouse";
import { urunler } from "./urun-listesi";

const cidler = (vid: number, pid: number): [number, number][] => {
  const all = [...new Set((ATK_MOUSE_DEVICES as readonly { vendorId: number; productId: number; cidMid?: string }[]).filter((x) => x.vendorId === vid && x.productId === pid && x.cidMid).map((x) => x.cidMid!))];
  return all.length ? all.map((s) => s.split(",").map(Number) as [number, number]) : [pid === 0xf58e ? [2, 12] : [2, 28]];
};
const sensorOf = (vid: number, pid: number, cid: number[]): string | null => {
  const e = (ATK_MOUSE_DEVICES as readonly { vendorId: number; productId: number; cidMid?: string; sensor: string }[]).find((x) => x.vendorId === vid && x.productId === pid && (!x.cidMid || x.cidMid === cid.join()));
  return e ? (atkCatalogSensorToSensor(e.sensor as never) as string | null) : null;
};
type Sonuc = Record<string, string>;
async function dene(m: SanalMouse): Promise<Sonuc> {
  const r: Sonuc = {};
  const ac = async (): Promise<MouseClient> => {
    const s = pickSession([m.tak()], "mouse");
    if (s?.kind !== "mouse") throw new Error("sürücü yok");
    await s.client.open?.();
    return s.client;
  };
  let c = await ac();
  let st = await c.readStatus();
  r.Pil = st.batteryPercent === 76 ? "PASS" : `FAIL ${st.batteryPercent}`;
  /** Yaz → çıkar → yeniden tak → oku */
  const yaz = async (ad: string, git: () => Promise<unknown> | undefined, oku: () => unknown, beklenen: unknown): Promise<void> => {
    try {
      await git();
      await c.close();
      c = await ac();
      st = await c.readStatus();
      const v = oku();
      r[ad] = JSON.stringify(v) === JSON.stringify(beklenen) ? "PASS" : `FAIL beklenen ${JSON.stringify(beklenen)}, okunan ${JSON.stringify(v)}`;
    } catch (e) {
      r[ad] = `FAIL ${(e as Error).message}`;
      await c.close().catch(() => undefined);
      c = await ac();
      st = await c.readStatus();
    }
  };
  if (c.setDpiStages && st.dpiStages) {
    const i = st.activeDpiStage ?? 0;
    const y = st.dpiStages.map((x, k) => ({ x: k === i ? 1200 : x, y: k === i ? 1200 : x }));
    await yaz("DPI", () => c.setDpiStages!(y as never), () => st.dpi, 1200);
  }
  const hz = st.pollingRates.find((x) => x !== st.pollingRateHz);
  if (c.setPollingRate && hz) await yaz("Hz", () => c.setPollingRate!(hz), () => st.pollingRateHz, hz);
  const tus = st.buttons && st.buttonOptions && Object.keys(st.buttons)[3];
  if (c.setButton && tus) {
    const is = st.buttonOptions!.find((o) => o !== st.buttons![tus as never]) as unknown;
    if (is) await yaz("Tuş", () => c.setButton!(tus, is as string), () => st.buttons![tus as never], is);
  }
  const lod = st.lod && st.lods.find((x) => x !== st.lod);
  // VXE R1'in 0xf58e alıcısı LOD'u anlık uygular; bellekte kalıp kalmadığı üreticinin belgesinde yok, burada ölçülemez.
  if (c.setLod && lod && m.kimlik.pid !== 0xf58e) await yaz("LOD", () => c.setLod!(lod), () => st.lod, lod);
  if (c.setMotionSync && st.motionSync !== null) await yaz("Motion Sync", () => c.setMotionSync!(!st.motionSync), () => st.motionSync, !st.motionSync);
  await c.close();
  r["Bozuk paket"] = m.bozuk ? `FAIL ${m.bozuk}` : "PASS";
  return r;
}
test("sanal ATK / VXE / VGN mouse: ayar yazılır, çıkarılıp takılınca bellekte kalır", async () => {
  const liste = urunler().filter((u) => u.tip === "mouse" && [0x373b, 0x3554].includes(u.vid)).flatMap((u) =>
    cidler(u.vid, u.pid).map((cid) => new SanalMouse({ vid: u.vid, pid: u.pid, ad: u.usb, sayfalar: u.sayfalar.filter(([p]) => p !== 0xff02) as never, cid, sensor: sensorOf(u.vid, u.pid, cid) })));
  const ad: Record<string, number> = {};
  const uygun = liste.filter((m) => { const c = createSupportedClient(m.tak()); ad[c?.constructor.name ?? "yok"] = (ad[c?.constructor.name ?? "yok"] ?? 0) + 1; return c instanceof AtkHidClient; });
  console.log(ad);
  const cikti = await Promise.all(uygun.map(async (m) => ({ ...m.kimlik, r: await dene(m).catch((e: Error) => ({ Bağlanma: `FAIL ${e.message}` })) })));
  if (process.env.RAPOR) writeFileSync(process.env.RAPOR, JSON.stringify(cikti));
  const hatali = cikti.filter((x) => Object.values(x.r).some((v) => v.startsWith("FAIL")));
  console.log(liste.length, "kayıt,", uygun.length, "sanal mouse,", hatali.length, "hatalı");
  expect(hatali).toEqual([]);
  expect(cikti.length).toBeGreaterThan(150);
}, 300_000);
