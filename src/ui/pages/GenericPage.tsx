import { useState } from "react";
import { tx } from "../../shared/i18n";
import { COMMON, type Site } from "../../shared/sites";
import { isPointing, type Device } from "../../shared/types";
import { setKind } from "../../state/choices";
import { saveText } from "../../state/files";
import { notify } from "../../state/hub";
import { trouble } from "../../state/log";
import { BasicPanel } from "./BasicPanel";

/** Cihazın bildirdiği bölümler: sürücü yazmak için gereken bilgi budur. Seri numarası yazılmaz. */
async function deviceReport(device: Device, reason: string | undefined): Promise<string> {
  const reports = (list: readonly HIDReportInfo[] | undefined): (number | undefined)[] | undefined => list?.map((r) => r.reportId);
  const all = (await navigator.hid?.getDevices()) ?? [];
  const hid = all
    .filter((h) => h.vendorId === device.vendorId && h.productId === device.productId)
    .map((h) => ({
      name: h.productName,
      collections: h.collections.map((c) => ({ page: c.usagePage, usage: c.usage, in: reports(c.inputReports), out: reports(c.outputReports), feature: reports(c.featureReports) })),
    }));
  const { serial: _serial, id: _id, photo: _photo, ...rest } = device;
  return JSON.stringify({ format: "uph-device-report", version: 2, ...rest, reason: reason ?? null, hid }, null, 2);
}
/** Mouse ile klavye karıştıysa düzelten düğme. */
export function KindButton({ device }: { device: Device }) {
  const mouse = device.category === "mouse";
  return (
    <button type="button" className="cap" onClick={() => setKind(device, mouse ? "keyboard" : "mouse")}>
      {mouse ? tx("Bu mouse değil, klavye") : tx("Bu klavye değil, mouse")}
    </button>
  );
}
interface Props {
  device: Device;
  /** Sürücünün neden bağlanamadığı. */
  reason?: string;
  /** Üreticinin bilinen ayar sayfası veya programı: varsa ortak sayfalar önerilmez. */
  maker: Site | null;
  onMaker(): void;
  onCommon(site: Site): void;
}
/** Sürücüsü olmayan cihaz: her zaman çalışan Windows ayarları, ortak üretici sayfaları ve rapor. */
export function GenericPage({ device, reason, maker, onMaker, onCommon }: Props) {
  const [busy, setBusy] = useState(false);
  const kind = isPointing(device.category) ? device.category : null;
  const save = async (): Promise<void> => {
    setBusy(true);
    try {
      if (await saveText(tx("cihaz raporu.json"), await deviceReport(device, reason), "json")) notify(tx("Rapor kaydedildi."));
    } catch (e) {
      trouble("Cihaz raporu", e);
      notify(tx("Rapor kaydedilemedi. Başka bir klasör dene."), "bad");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-8">
      {kind && (
        <>
          <BasicPanel kind={kind} />
          <section>
            <h2 className="text-lg font-semibold">{kind === "mouse" ? tx("DPI, Hz ve sensör") : tx("Işık modları ve tuş hassasiyeti")}</h2>
            {maker ? (
              <>
                <p className="mt-1 max-w-[70ch] text-dim">{tx("Bu modelin cihaz ayarları üreticinin kendi arayüzünden değişir: {0}.", maker.name)}</p>
                <button type="button" className="cap mt-4" onClick={onMaker}>
                  {tx("Üretici ayarını aç")}
                </button>
              </>
            ) : (
              <>
                <p className="mt-1 max-w-[70ch] text-dim">
                  {tx("Bu ayarlar cihazın içinde durur ve bu modelin sürücüsü henüz yok. Birçok marka aşağıdaki ortak ayar sayfalarını kullanır. Sırayla dene: sayfadaki bağlanma düğmesine bas, cihazını tanıyan sayfa ayarları açar.")}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  {COMMON[kind].map((site) => (
                    <button key={site.key} type="button" className="cap" onClick={() => onCommon(site)}>
                      {tx("{0} ile dene", site.name)}
                    </button>
                  ))}
                </div>
                <p className="mt-3 max-w-[70ch] text-amber">{tx("Sayfa cihazını başka bir model adıyla gösterirse ayar değiştirme, sıradakini dene.")}</p>
              </>
            )}
          </section>
        </>
      )}
      <section className="rounded-lg bg-tray p-6">
        <h2 className="text-lg font-semibold">{tx("Sürücüsünün eklenmesini iste")}</h2>
        <p className="mt-2 max-w-[70ch] text-dim">
          {tx('Raporu kaydedip gönder, modele göre sürücü eklenebilir. Sürücüsü olan bir cihazsa üreticinin programını kapat, cihazı çıkarıp yeniden tak ve "Yeniden oku"ya bas.')}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className="cap" disabled={busy} onClick={() => void save()}>
            {tx("Raporu kaydet")}
          </button>
          {kind && <KindButton device={device} />}
        </div>
      </section>
    </div>
  );
}
