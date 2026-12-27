import { tx } from "../core/dil";
import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isCommon, type Site } from "../core/sites";
import { setSite, useHub } from "../core/store";
import type { Peripheral } from "../core/types";

/** Üreticinin ayar sayfası bu kutunun üstüne, uygulama penceresinin içine yerleştirilir. */
export function SitePage({ site, device }: { site: Site; device: Peripheral }) {
  const box = useRef<HTMLDivElement>(null), [state, setState] = useState<"loading" | "ready" | "error">("loading"), [missing, setMissing] = useState(false), menu = useHub((s) => s.menuOpen);
  useEffect(() => {
    const off = window.uph?.onSite((s) => { if (s.key !== site.key) return; if (s.state === "no-device") setMissing(true); else { setState(s.state); if (s.state === "ready") setMissing(false); } });
    let live = true;
    void setSite(device.id).then(() => { if (live) void window.uph?.siteOpen(site.key, { vendorId: device.vendorId, productId: device.productId }); });
    return () => { live = false; off?.(); window.uph?.siteClose(); void setSite(null); };
  }, [site.key, device.id]);
  useEffect(() => {
    const place = () => { const r = box.current?.getBoundingClientRect(); if (r) window.uph?.sitePlace({ x: r.x, y: r.y, width: r.width, height: r.height, shown: !menu && state === "ready" }); };
    place(); const o = new ResizeObserver(place); o.observe(box.current!); window.addEventListener("resize", place);
    return () => { o.disconnect(); window.removeEventListener("resize", place); };
  }, [menu, state, missing]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {missing && <p role="status" className="mb-3 text-amber">{isCommon(site) ? tx("{0} bu cihazı tanımadı. Geri dönüp sıradaki sayfayı dene.", site.name) : <>{site.name}{" "}{tx("sayfası takılı bir cihaz bulamadı. Kabloyu veya alıcıyı çıkarıp yeniden tak, sonra sayfadaki bağlanma düğmesine tekrar bas.")}</>}</p>}
      <div ref={box} className="grid min-h-0 flex-1 place-items-center rounded-lg bg-tray">
        {state === "error" ? <div className="text-center"><p>{site.name}{" "}{tx("sayfası açılamadı. İnternet bağlantını kontrol et.")}</p><button type="button" className="cap mt-4" onClick={() => { setState("loading"); window.uph?.siteReload(); }}>{tx("Yeniden dene")}</button></div>
          : state === "loading" ? <p className="text-dim">{site.name}{" "}{tx("ayar sayfası açılıyor…")}</p> : null}
      </div>
    </div>
  );
}
export const SiteReload = () => <button type="button" className="cap flex items-center gap-2" onClick={() => window.uph?.siteReload()}><RefreshCw size={15} />{tx("Sayfayı yenile")}</button>;
