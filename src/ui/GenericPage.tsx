import { tx } from "../core/dil";
import { useState } from "react";
import { exportJson, notify } from "../core/store";
import type { Peripheral } from "../core/types";

/** Sürücü bağlanamadığında: teknik tablo yerine ne yapılacağını söyler. */
export function GenericPage({ device, reason }: { device: Peripheral; reason?: string }) {
  const [busy, setBusy] = useState(false);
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
    <div className="rounded-lg bg-tray p-6"><h2 className="text-lg font-semibold">{tx("Bu cihazın ayarlarına bağlanılamadı")}</h2>
      <p className="mt-2 max-w-[70ch] text-dim">{tx("Üreticinin programını (örneğin ATK HUB) ve ayar sayfası açık olan tarayıcıyı kapat, cihazı çıkarıp yeniden tak, sonra \"Yeniden oku\"ya bas. Düzelmezse raporu kaydedip gönder, modele göre sürücü eklenebilir.")}</p>
      <button type="button" className="cap mt-4" disabled={busy} onClick={() => void report()}>{tx("Raporu kaydet")}</button></div>
  );
}
