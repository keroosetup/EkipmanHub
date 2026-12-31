import { RefreshCw } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { tx } from "../../shared/i18n";
import { isCommon, type Site } from "../../shared/sites";
import type { Device } from "../../shared/types";
import { call, listen, tell, tryCall } from "../../state/desktop";
import { useHub } from "../../state/hub";
import { setSite } from "../../state/sessions";

interface Props {
  site: Site;
  device: Device;
}
/**
 * Üreticinin ayar sayfası uygulama penceresinin içinde açılır. Sayfa cihazla konuşurken uygulama aradan çekilir;
 * aynı cihaz için başka sayfaya geçilirken cihaz boşuna yeniden bağlanmaz.
 */
export function SitePage({ site, device }: Props) {
  const owned = useRef<Promise<void>>(Promise.resolve());
  const { id } = device;
  useLayoutEffect(() => {
    owned.current = setSite(id);
    return () => void setSite(null);
  }, [id]);
  return <SiteFrame key={`${id} ${site.key}`} site={site} device={device} ready={() => owned.current} />;
}

function SiteFrame({ site, device, ready }: Props & { ready(): Promise<void> }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  /** Sayfa takılı bir cihaz bulamadı. */
  const [missing, setMissing] = useState(false);
  // Menü ve pencereler sayfanın altında kalmasın diye onlar açıkken sayfa gizlenir.
  const covered = useHub((s) => s.overlays > 0);
  // Sayfa bir kez açılır; bu bilgiler onun ömrü boyunca değişmez (bileşenin anahtarı ikisini de içerir).
  const first = useRef({ key: site.key, ready, vendorId: device.vendorId, productId: device.productId });
  useEffect(() => {
    const { key, ready: wait, vendorId, productId } = first.current;
    let live = true;
    const off = listen("site:state", (s) => {
      if (s.key !== key) return;
      if (s.state === "no-device") {
        setMissing(true);
        return;
      }
      setState(s.state);
      if (s.state === "ready") setMissing(false);
    });
    const open = async (): Promise<void> => {
      await wait();
      if (!live) return;
      const opened = await call("site:open", key, { vendorId, productId }).catch(() => false);
      if (live && !opened) setState("error");
    };
    void open();
    return () => {
      live = false;
      off();
      tell("site:close");
    };
  }, []);
  useEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    const place = (): void => {
      const r = element.getBoundingClientRect();
      tell("site:place", { x: r.x, y: r.y, width: r.width, height: r.height, shown: !covered && state === "ready" });
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(element);
    window.addEventListener("resize", place);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [covered, state]);
  const missingText = isCommon(site)
    ? tx("{0} bu cihazı tanımadı. Geri dönüp sıradaki sayfayı dene.", site.name)
    : tx("{0} sayfası takılı bir cihaz bulamadı. Kabloyu veya alıcıyı çıkarıp yeniden tak, sonra sayfadaki bağlanma düğmesine tekrar bas.", site.name);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {missing && (
        <p role="status" className="mb-3 text-amber">
          {missingText}
        </p>
      )}
      <div ref={box} className="grid min-h-0 flex-1 place-items-center rounded-lg bg-tray">
        {state === "error" && (
          <div className="text-center">
            <p>{tx("{0} sayfası açılamadı. İnternet bağlantını kontrol et.", site.name)}</p>
            <div className="mt-4 flex justify-center gap-3">
              <button
                type="button"
                className="cap"
                onClick={() => {
                  setState("loading");
                  tell("site:reload");
                }}
              >
                {tx("Yeniden dene")}
              </button>
              <OpenInBrowser site={site} />
            </div>
          </div>
        )}
        {state === "loading" && <p className="text-dim">{tx("{0} ayar sayfası açılıyor…", site.name)}</p>}
      </div>
    </div>
  );
}
const OpenInBrowser = ({ site }: { site: Site }) => (
  <button type="button" className="cap" onClick={() => void tryCall("site:browser", undefined, site.key)}>
    {tx("Tarayıcıda aç")}
  </button>
);
export const SiteTools = ({ site }: { site: Site }) => (
  <>
    <OpenInBrowser site={site} />
    <SiteReload />
  </>
);
const SiteReload = () => (
  <button type="button" className="cap flex items-center gap-2" onClick={() => tell("site:reload")}>
    <RefreshCw size={15} />
    {tx("Sayfayı yenile")}
  </button>
);
