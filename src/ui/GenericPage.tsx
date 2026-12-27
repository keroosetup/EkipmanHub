import { tx } from "../core/dil";
import { useState } from "react";
import { COMMON, type Site } from "../core/sites";
import { exportJson, notify, setKind } from "../core/store";
import type { Peripheral } from "../core/types";
import { BasicPanel } from "./BasicPanel";

/** Sürücüsü olmayan cihaz: her zaman çalışan Windows ayarları, ortak üretici sayfaları ve rapor. */
export function GenericPage({ device, reason, onCommon }: { device: Peripheral; reason?: string; onCommon?(s: Site): void }) {
  const [busy, setBusy] = useState(false), kind = device.category === "mouse" ? "mouse" as const : device.category === "keyboard" ? "keyboard" as const : null;
  const report = async () => {
    setBusy(true);
    try {
      const all = (await navigator.hid?.getDevices()) ?? [];
      const hid = all.filter((h) => h.vendorId === device.vendorId && h.productId === device.productId).map((h) => ({ name: h.productName, collections: h.collections.map((c) => ({ page: c.usagePage, usage: c.usage, in: c.inputReports?.map((r) => r.reportId), out: c.outputReports?.map((r) => r.reportId), feature: c.featureReports?.map((r) => r.reportId) })) }));
      const { serial: _s, id: _i, ...d } = device;
      if (await exportJson(tx("cihaz raporu.json"), { format: "uph-device-report", version: 2, ...d, reason: reason ?? null, hid })) notify(tx("Rapor kaydedildi. Dosyayı sohbete ekle."));
    } catch { notify(tx("Rapor kaydedilemedi. Başka bir klasör dene."), "bad"); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-8">
      {kind && <BasicPanel kind={kind} />}
      {kind && onCommon && <section><h2 className="text-lg font-semibold">{kind === "mouse" ? tx("DPI, Hz ve sensör") : tx("Işık modları ve tuş hassasiyeti")}</h2>
        <p className="mt-1 max-w-[70ch] text-dim">{tx("Bu ayarlar cihazın içinde durur ve bu modelin sürücüsü henüz yok. Birçok marka aşağıdaki ortak ayar sayfalarını kullanır. Sırayla dene: sayfadaki bağlanma düğmesine bas, cihazını tanıyan sayfa ayarları açar.")}</p>
        <div className="mt-4 flex flex-wrap gap-3">{COMMON[kind].map((s) => <button key={s.key} type="button" className="cap" onClick={() => onCommon(s)}>{tx("{0} ile dene", s.name)}</button>)}</div>
        <p className="mt-3 max-w-[70ch] text-amber">{tx("Sayfa cihazını başka bir model adıyla gösterirse ayar değiştirme, sıradakini dene.")}</p></section>}
      <section className="rounded-lg bg-tray p-6"><h2 className="text-lg font-semibold">{tx("Sürücüsünün eklenmesini iste")}</h2>
        <p className="mt-2 max-w-[70ch] text-dim">{tx("Raporu kaydedip gönder, modele göre sürücü eklenebilir. Sürücüsü olan bir cihazsa üreticinin programını kapat, cihazı çıkarıp yeniden tak ve \"Yeniden oku\"ya bas.")}</p>
        <div className="mt-4 flex flex-wrap gap-3"><button type="button" className="cap" disabled={busy} onClick={() => void report()}>{tx("Raporu kaydet")}</button>
          {kind && <button type="button" className="cap" onClick={() => setKind(device, kind === "mouse" ? "keyboard" : "mouse")}>{kind === "mouse" ? tx("Bu mouse değil, klavye") : tx("Bu klavye değil, mouse")}</button>}</div></section>
    </div>
  );
}
