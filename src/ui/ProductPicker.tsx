import { lang, tx } from "../core/dil";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BRANDS, findBrand } from "../core/catalog";
import { JACK_ID } from "../core/enumeration";
import { notPlugged, type KnownDevice } from "../core/known";
import { offers } from "../core/offered";
import { sameBrand, matchProduct, shortTitle, TYPE, type Product } from "../core/products";
import { allDevices, forgetKnown, openDevice, saveCustom, useHub } from "../core/store";
import type { Category, Peripheral } from "../core/types";
import { ShopImage } from "./ShopImage";

const WHAT: Partial<Record<Category, string>> = { keyboard: tx("klavyeler"), mouse: tx("mouse'lar"), audio: tx("kulaklıklar"), mic: tx("mikrofonlar") };
/** Kayıtlı cihaza tıklayınca yalnızca o an takılıysa sayfası açılır. Önce yalnızca bu bilgisayara takılmış cihazlar görünür; bütün modeller ancak ad yazılınca aranır. */
const listed = (p: Product): boolean => { const b = BRANDS.find((x) => sameBrand(p, x.name)); return !b || offers(b.id, p); };
export function ProductPicker({ device, pick, close }: { device: Peripheral; pick(p: Product): void; close(): void }) {
  const category = device.category, picks = useHub((s) => s.picks), [away, setAway] = useState<string | null>(null), [brand, setBrand] = useState(""), [model, setModel] = useState("");
  const box = useRef<HTMLDialogElement>(null), [q, setQ] = useState(""), products = useHub((s) => s.products), all = useHub((s) => s.known), raw = useHub((s) => s.raw), audio = useHub((s) => s.audio), kinds = useHub((s) => s.kinds);
  useEffect(() => { box.current?.showModal(); }, []);
  const words = q.toLocaleLowerCase("tr").split(/\s+/).filter(Boolean), typed = q.trim().length > 1;
  const list = typed ? products.filter((p) => TYPE[category]?.test(p.type) && listed(p) && words.every((w) => p.title.toLocaleLowerCase("tr").includes(w))).slice(0, 24) : [];
  const plugged = new Map(allDevices({ raw, audio, showDemo: false, custom: [], kinds }).map((d) => { const k = `${d.vendorId}:${d.productId}`; return [d.id === JACK_ID ? `jack:${picks[k]?.handle}` : k, d] as const; })), jack = [...plugged.values()].some((d) => d.id === JACK_ID);
  const now = { has: (k: string) => plugged.has(k) };
  const choose = (k: KnownDevice) => { const d = plugged.get(k.key); if (d) { close(); openDevice(d.id); } else if (k.key.startsWith("jack:") && jack && k.pick && device.id === JACK_ID) pick(k.pick); else setAway(`${k.name}: ${notPlugged(k.category)}`); };
  // Kimliği belli olan cihaza başka model verilemez; yalnızca modelini bildirmeyen cihazda listeden seçim yapılır.
  const free = device.id === JACK_ID || !device.brandId, saved = (p: Product) => known.find((k) => photo(k)?.handle === p.handle);
  const found = (p: Product) => { const k = saved(p); if (free) pick(p); else if (k) choose(k); else setAway(tx("{0}: {1} Bu bilgisayarda kayıtlı da değil.", shortTitle(p), notPlugged(category))); };
  const name = () => { const full = `${brand.trim()} ${model.trim()}`.trim(); saveCustom({ vendorId: device.vendorId, productId: device.productId, name: full, brandId: findBrand({ vendorId: 0, name: full, manufacturer: "" })?.id ?? null, category }); close(); };
  const photo = (k: KnownDevice) => k.pick ?? matchProduct(products, { name: k.name, brand: BRANDS.find((b) => b.id === k.brandId)?.name ?? null, category: k.category });
  const known = all.filter((k) => k.category === category).sort((a, b) => Number(now.has(b.key)) - Number(now.has(a.key)) || b.last - a.last);
  const tile = "w-full rounded-lg bg-tray p-3 text-left";
  const grid = "grid auto-rows-max grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-4";
  return (
    <dialog ref={box} onClose={close} onClick={(e) => { if (e.target === box.current) box.current?.close(); }} className="m-auto h-[80vh] w-[860px] max-w-[92vw] rounded-xl border border-line bg-desk p-0 text-legend backdrop:bg-black/60">
      <div className="flex h-full flex-col p-6"><div className="mb-4 flex items-center gap-4"><h2 className="flex-1 text-xl font-semibold">{typed ? tx("Arama sonuçları") : tx("Bu bilgisayara takılan {0}", WHAT[category] ?? tx("cihazlar"))}</h2><button type="button" className="cap" onClick={() => box.current?.close()}>{tx("Kapat")}</button></div>
        <input className="field mb-4 w-full" placeholder={tx("Listede yoksa modelin adını yaz")} aria-label={tx("Listede yoksa modelin adını yaz")} value={q} onChange={(e) => { setQ(e.target.value); setAway(null); }} />
        {away && <p role="status" className="mb-4 rounded-md bg-tray px-4 py-3 font-semibold text-amber">{away}</p>}
        {!typed && !device.brandId && device.id !== JACK_ID && <form className="mb-5 rounded-lg bg-tray p-4" onSubmit={(e) => { e.preventDefault(); if (brand.trim()) name(); }}><p>{tx("Takılı cihaz markasını bildirmiyor (")}{device.name}{tx("). Kutusundaki markayı ve modeli yazarsan hep bu adla tanınır.")}</p><div className="mt-3 flex flex-wrap gap-3"><input className="field w-48" list="markalar" placeholder={tx("Marka, örneğin Hawk")} aria-label={tx("Marka")} value={brand} onChange={(e) => setBrand(e.target.value)} /><datalist id="markalar">{BRANDS.filter((b) => b.categories.includes(category)).map((b) => <option key={b.id} value={b.name} />)}</datalist><input className="field w-48" placeholder={tx("Model, örneğin HK258")} aria-label={tx("Model")} value={model} onChange={(e) => setModel(e.target.value)} /><button type="submit" className="cap cap-main" disabled={!brand.trim()}>{tx("Kaydet")}</button></div></form>}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {typed ? (list.length ? <ul className={grid}>{list.map((p) => <li key={p.handle}><button type="button" className={`${tile} cursor-pointer hover:bg-cap`} onClick={() => found(p)}><span className="block h-28 overflow-hidden"><ShopImage product={p} width={360} className="h-full w-full object-contain" fallback={<span />} /></span><span className="mt-2 block">{shortTitle(p)}</span><span className={`block text-[13px] ${saved(p) ? "text-teal" : "text-dim"}`}>{(() => { const k = saved(p); return !k ? tx("Kayıtlı değil") : now.has(k.key) ? tx("Şu an takılı") : tx("Kayıtlı, takılı değil"); })()}</span></button></li>)}</ul> : <p className="text-dim">{tx("Bu adla bir model bulunamadı.")}</p>)
            : known.length ? <ul className={grid}>{known.map((k) => { const p = photo(k), body = <><span className="block h-28 overflow-hidden">{p ? <ShopImage product={p} width={360} className="h-full w-full object-contain" fallback={<span />} /> : <span className="grid h-full place-items-center text-dim">{tx("Fotoğrafı yok")}</span>}</span><span className="mt-2 block">{k.name}</span><span className="block text-[13px] text-dim">{now.has(k.key) ? tx("Şu an takılı") : tx("Takılı değil, son görülme: {0}", new Date(k.last).toLocaleDateString(lang))}</span></>;
              return <li key={k.key} className="relative"><button type="button" className={`${tile} cursor-pointer hover:bg-cap ${now.has(k.key) ? "" : "opacity-60"}`} onClick={() => choose(k)}>{body}</button>{!now.has(k.key) && <button type="button" className="absolute right-2 top-2 grid size-8 cursor-pointer place-items-center rounded-md bg-desk/80 text-dim hover:text-legend" title={tx("Listeden kaldır")} aria-label={tx("{0} cihazını listeden kaldır", k.name)} onClick={() => forgetKnown(k.key)}><X size={15} /></button>}</li>; })}</ul>
            : <p className="text-dim">{tx("Henüz kayıtlı cihaz yok. Taktığın her cihaz buraya kendiliğinden kaydedilir.")}</p>}
        </div>
      </div>
    </dialog>
  );
}
