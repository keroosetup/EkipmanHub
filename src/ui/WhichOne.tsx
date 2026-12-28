import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BRANDS, brandIn, findBrand } from "../core/catalog";
import { tx } from "../core/dil";
import { answerName } from "../core/identity";
import { OFFERED, offers } from "../core/offered";
import { wrongReport } from "../core/print";
import { sameBrand, shortTitle, TYPE, type Product } from "../core/products";
import { answer, forgetAnswer, notify, saveText, useHub } from "../core/store";
import type { Category, Peripheral } from "../core/types";
import { ShopImage } from "./ShopImage";

const ASK: Partial<Record<Category, string>> = { keyboard: tx("Bu klavye hangisi?"), mouse: tx("Bu mouse hangisi?"), audio: tx("Bu kulaklık hangisi?"), mic: tx("Bu mikrofon hangisi?") };
const HEAD: Partial<Record<Category, string>> = { keyboard: tx("Klavye markaları"), mouse: tx("Mouse markaları"), audio: tx("Kulaklık markaları"), mic: tx("Mikrofon markaları") };
/** "Bu hangisi?" ve "Yanlış tanındı": kullanıcı doğru ürünü seçer, isterse raporu kopyalayıp gönderir. */
export function WhichOne({ device, shown, brandId, close }: { device: Peripheral; shown: string; brandId?: string; close(): void }) {
  const box = useRef<HTMLDialogElement>(null), products = useHub((s) => s.products), version = useHub((s) => s.version);
  const [brand, setBrand] = useState(BRANDS.find((b) => b.id === brandId)?.name.split(" / ")[0] ?? ""), [model, setModel] = useState(""), [report, setReport] = useState<string | null>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  const low = (t: string) => t.toLocaleLowerCase("tr"), words = low(model).split(/\s+/).filter(Boolean), found = brand.trim() ? findBrand({ vendorId: 0, name: brand, manufacturer: "" }) : null, own = found?.categories.includes(device.category) ? found : null, foreign = !!found && !own;
  // Seçili marka varken liste daralmaz: kaydırıp başka markaya geçilebilir. Yalnızca elle yazılırken süzülür.
  const names = useMemo(() => OFFERED.filter((b) => b.categories.includes(device.category)).map((b) => ({ id: b.id, name: b.name.split(" / ")[0]!.replace("FGG Madlions", "MADLIONS"), full: b.name })).sort((a, b) => a.name.localeCompare(b.name, "tr")), [device.category]);
  const exact = names.some((b) => low(b.name) === low(brand.trim())), shownBrands = exact || !brand.trim() ? names : names.filter((b) => low(b.full).includes(low(brand.trim())));
  const side = useRef<HTMLUListElement>(null), field = useRef<HTMLInputElement>(null);
  useEffect(() => { const on = side.current?.querySelector<HTMLElement>("[aria-pressed=true]"); if (on && side.current) side.current.scrollTop = on.offsetTop - side.current.clientHeight / 2 + on.clientHeight / 2; }, [own?.id]);
  const ready = !!own || !foreign && model.trim().length > 1;
  const list = ready ? products.filter((p) => TYPE[device.category]?.test(p.type) && (!own || sameBrand(p, own.name) || brandIn(p.title)?.id === own.id) && words.every((w) => low(p.title).includes(w)) && (() => { const b = BRANDS.find((x) => sameBrand(p, x.name)); return !b || offers(b.id, p); })()).slice(0, 60) : [];
  const done = (name: string, id: string | null, photo?: Product) => { setReport(wrongReport(device, name, shown, version)); answer(device, name, id, photo); };
  const pick = (p: Product) => { const id = own?.id ?? brandIn(p.title)?.id ?? BRANDS.find((b) => sameBrand(p, b.name))?.id ?? null; done(answerName(p, id), id, p); };
  const typedName = () => { const name = `${brand.trim()} ${model.trim()}`.trim(); done(name, found?.id ?? null); };
  const copy = async () => { try { await navigator.clipboard.writeText(report!); notify(tx("Rapor kopyalandı.")); } catch { notify(tx("Kopyalanamadı. Dosya olarak kaydet."), "bad"); } };
  return (
    <dialog ref={box} onClose={close} onClick={(e) => { if (e.target === box.current) box.current?.close(); }} className="m-auto h-[80vh] w-[860px] max-w-[92vw] rounded-xl border border-line bg-desk p-0 text-legend backdrop:bg-black/60">
      <div className="flex h-full flex-col p-6">
        <div className="mb-4 flex items-center gap-4"><h2 className="flex-1 text-xl font-semibold">{report ? tx("Kaydedildi") : ASK[device.category] ?? tx("Bu hangisi?")}</h2><button type="button" className="cap" onClick={() => box.current?.close()}>{tx("Kapat")}</button></div>
        {report ? <div className="min-h-0 flex-1 overflow-y-auto">
          <p className="max-w-[70ch]">{tx("Bu cihaz bu bilgisayarda artık seçtiğin adla tanınacak.")}</p>
          <p className="mt-2 max-w-[70ch] text-dim">{tx("Herkeste doğru tanınması için aşağıdaki raporu EkipmanHub'ı sana gönderen kişiye at. Rapor kendiliğinden hiçbir yere gitmez, seri numarası yazmaz.")}</p>
          <pre className="mt-4 whitespace-pre-wrap break-all rounded-lg bg-tray p-4 text-[13px] select-text">{report}</pre>
          <div className="mt-4 flex flex-wrap gap-3"><button type="button" className="cap cap-main" onClick={() => void copy()}>{tx("Raporu kopyala")}</button><button type="button" className="cap" onClick={() => void saveText(tx("cihaz raporu.txt"), report)}>{tx("Dosya olarak kaydet")}</button></div>
        </div> : <>
          <form className="mb-4 flex flex-wrap gap-3" onSubmit={(e) => { e.preventDefault(); if (brand.trim()) typedName(); }}>
            <span className="relative w-52"><input ref={field} className="field w-full pr-10" placeholder={tx("Marka")} aria-label={tx("Marka")} value={brand} onChange={(e) => setBrand(e.target.value)} />{brand && <button type="button" className="absolute inset-y-0 right-0 grid w-10 cursor-pointer place-items-center text-dim hover:text-legend" title={tx("Markayı sıfırla")} aria-label={tx("Markayı sıfırla")} onClick={() => { setBrand(""); setModel(""); if (side.current) side.current.scrollTop = 0; field.current?.focus(); }}><X size={16} /></button>}</span>
            <input className="field w-64" placeholder={tx("Kutusunda yazan model")} aria-label={tx("Kutusunda yazan model")} value={model} onChange={(e) => setModel(e.target.value)} />
            <button type="submit" className="cap" disabled={!brand.trim()}>{tx("Bu adla kaydet")}</button>
            {device.chosen && <button type="button" className="cap" onClick={() => { forgetAnswer(device); box.current?.close(); }}>{tx("Verdiğim adı sil")}</button>}</form>
          <p className="mb-4 text-dim">{tx("Soldan markayı seç, sonra fotoğrafına bas. Listede yoksa markayı ve modeli yazıp kaydet.")}</p>
          <div className="flex min-h-0 flex-1 gap-5">
          <div className="flex w-52 shrink-0 flex-col"><h3 className="mb-2 font-semibold">{HEAD[device.category] ?? tx("Markalar")}</h3><ul ref={side} aria-label={tx("Markalar")} className="relative min-h-0 flex-1 overflow-y-auto rounded-lg bg-tray p-2">{shownBrands.map((b) => { const on = low(b.name) === low(brand.trim()) || own?.id === b.id; return <li key={b.id}><button type="button" aria-pressed={on} className={`w-full cursor-pointer rounded-md px-3 py-1.5 text-left ${on ? "bg-legend font-semibold text-desk" : "hover:bg-cap"}`} onClick={() => { setBrand(b.name); setModel(""); }}>{b.name}</button></li>; })}{!shownBrands.length && <li className="px-3 py-1.5 text-dim">{foreign ? tx("Bu marka bu türün listesinde yok. Eminsen modeli yazıp kaydedebilirsin.") : tx("Listede yok, yine de yazıp kaydedebilirsin.")}</li>}</ul></div>
          <div className="min-h-0 flex-1 overflow-y-auto">{list.length ? <ul className="grid auto-rows-max grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-4">{list.map((p) => <li key={p.handle}><button type="button" className="w-full cursor-pointer rounded-lg bg-tray p-3 text-left hover:bg-cap" onClick={() => pick(p)}><span className="block h-28 overflow-hidden"><ShopImage product={p} width={360} className="h-full w-full object-contain" fallback={<span />} /></span><span className="mt-2 block">{shortTitle(p)}</span></button></li>)}</ul>
            : <p className="text-dim">{ready ? tx("Bu adla bir model bulunamadı.") : tx("Önce markayı seç.")}</p>}</div></div></>}
      </div>
    </dialog>
  );
}
