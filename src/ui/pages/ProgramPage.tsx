import { useEffect, useState } from "react";
import { tx } from "../../shared/i18n";
import type { Site } from "../../shared/sites";
import type { Device } from "../../shared/types";
import { tryCall } from "../../state/desktop";
import { useHub } from "../../state/hub";
import { setSite } from "../../state/sessions";

/**
 * Yalnızca Windows programı olan marka. Program kendi penceresinde açılır; başkasının penceresi uygulamaya gömülmez.
 * Bu sekme açıkken uygulama cihazı bırakır, iki program aynı anda konuşup birbirini bozmaz.
 */
export function ProgramPage({ site, device }: { site: Site; device: Device }) {
  const fromStore = useHub((s) => s.fromStore);
  /** undefined: aranıyor, null: kurulu değil. */
  const [program, setProgram] = useState<string | null>();
  const [state, setState] = useState<"idle" | "started" | "failed">("idle");
  const { id } = device;
  useEffect(() => {
    void setSite(id);
    return () => void setSite(null);
  }, [id]);
  useEffect(() => {
    let live = true;
    const look = (): void => {
      void tryCall("maker:find", null, site.key).then((name) => {
        if (live) setProgram(name);
      });
    };
    look();
    // Kullanıcı programı kurup geri dönünce düğme kendiliğinden değişir.
    window.addEventListener("focus", look);
    return () => {
      live = false;
      window.removeEventListener("focus", look);
    };
  }, [site.key]);
  const start = async (): Promise<void> => setState((await tryCall("maker:start", false, site.key)) ? "started" : "failed");
  return (
    <section className="max-w-[75ch] rounded-lg bg-tray p-6">
      <h2 className="text-lg font-semibold">{program ?? site.name}</h2>
      <p className="mt-2 text-dim">{tx("Bu markanın ayar uygulaması ayrı çalışır. Düğmeye basınca kendi penceresinde açılır, işin bitince buraya dönebilirsin.")}</p>
      {program === undefined && <p className="mt-4 text-dim">{tx("Kurulu mu diye bakılıyor…")}</p>}
      {program === null && <p className="mt-4 text-amber">{fromStore ? tx("Program bu bilgisayarda bulunamadı. Üreticinin sitesinden kurunca buradan açabilirsin.") : tx("Program bu bilgisayarda bulunamadı. Önce üreticinin sitesinden indirip kur.")}</p>}
      <div className="mt-4 flex flex-wrap gap-3">
        {program && (
          <button type="button" className="cap cap-main" onClick={() => void start()}>
            {tx("{0} programını aç", program)}
          </button>
        )}
        {program !== undefined && !fromStore && (
          <button type="button" className="cap" onClick={() => void tryCall("site:download", undefined, site.key)}>
            {tx("{0} indirme sayfası", site.name)}
          </button>
        )}
      </div>
      {state === "started" && (
        <p role="status" className="mt-4 text-teal">
          {tx("Program açıldı. Ayarların bitince onu kapat, sonra EkipmanHub Ayarları sekmesine dön.")}
        </p>
      )}
      {state === "failed" && (
        <p role="alert" className="mt-4 text-red">
          {tx("Program açılamadı. Başlat menüsünden kendin açmayı dene.")}
        </p>
      )}
    </section>
  );
}
