import { useEffect, useRef, useState } from "react";
import { BRANDS, brandIn, findBrand } from "../core/catalog";
import { tx } from "../core/dil";
import { answerName } from "../core/identity";
import { offers } from "../core/offered";
import { wrongReport } from "../core/print";
import { sameBrand, shortTitle, TYPE, type Product } from "../core/products";
import { answer, notify, saveText, useHub } from "../core/store";
import type { Peripheral } from "../core/types";
import { ShopImage } from "./ShopImage";

/** "Bu hangisi?" ve "Yanlış tanındı": kullanıcı doğru ürünü seçer, isterse raporu kopyalayıp gönderir. */
export function WhichOne({ device, shown, brandId, close }: { device: Peripheral; shown: string; brandId?: string; close(): void }) {
  const box = useRef<HTMLDialogElement>(null), products = useHub((s) => s.products), version = useHub((s) => s.version);
  const [brand, setBrand] = useState(BRANDS.find((b) => b.id === brandId)?.name.split(" / ")[0] ?? ""), [model, setModel] = useState(""), [report, setReport] = useState<string | null>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  const low = (t: string) => t.toLocaleLowerCase("tr"), words = low(model).split(/\s+/).filter(Boolean), own = brand.trim() ? findBrand({ vendorId: 0, name: brand, manufacturer: "" }) : null;
  const ready = !!own || model.trim().length > 1;
  const list = ready ? products.filter((p) => TYPE[device.category]?.test(p.type) && (!own || sameBrand(p, own.name) || brandIn(p.title)?.id === own.id) && words.every((w) => low(p.title).includes(w)) && (() => { const b = BRANDS.find((x) => sameBrand(p, x.name)); return !b || offers(b.id, p); })()).slice(0, 60) : [];
  const done = (name: string, id: string | null, photo?: Product) => { setReport(wrongReport(device, name, shown, version)); answer(device, name, id, photo); };
  const pick = (p: Product) => { const id = own?.id ?? brandIn(p.title)?.id ?? BRANDS.find((b) => sameBrand(p, b.name))?.id ?? null; done(answerName(p, id), id, p); };
  const typedName = () => { const name = `${brand.trim()} ${model.trim()}`.trim(); done(name, own?.id ?? null); };
  const copy = async () => { try { await navigator.clipboard.writeText(report!); notify(tx("Rapor kopyalandı.")); } catch { notify(tx("Kopyalanamadı. Dosya olarak kaydet."), "bad"); } };
  return (
    <dialog ref={box} onClose={close} onClick={(e) => { if (e.target === box.current) box.current?.close(); }} className="m-auto h-[80vh] w-[860px] max-w-[92vw] rounded-xl border border-line bg-desk p-0 text-legend backdrop:bg-black/60">
      <div className="flex h-full flex-col p-6">
        <div className="mb-4 flex items-center gap-4"><h2 className="flex-1 text-xl font-semibold">{report ? tx("Kaydedildi") : tx("Bu hangisi?")}</h2><button type="button" className="cap" onClick={() => box.current?.close()}>{tx("Kapat")}</button></div>
        {report ? <div className="min-h-0 flex-1 overflow-y-auto">
          <p className="max-w-[70ch]">{tx("Bu cihaz bu bilgisayarda artık seçtiğin adla tanınacak.")}</p>
          <p className="mt-2 max-w-[70ch] text-dim">{tx("Herkeste doğru tanınması için aşağıdaki raporu EkipmanHub'ı sana gönderen kişiye at. Rapor kendiliğinden hiçbir yere gitmez, seri numarası yazmaz.")}</p>
          <pre className="mt-4 whitespace-pre-wrap break-all rounded-lg bg-tray p-4 text-[13px] select-text">{report}</pre>
          <div className="mt-4 flex flex-wrap gap-3"><button type="button" className="cap cap-main" onClick={() => void copy()}>{tx("Raporu kopyala")}</button><button type="button" className="cap" onClick={() => void saveText(tx("cihaz raporu.txt"), report)}>{tx("Dosya olarak kaydet")}</button></div>
        </div> : <>
          <form className="mb-4 flex flex-wrap gap-3" onSubmit={(e) => { e.preventDefault(); if (brand.trim()) typedName(); }}>
            <input className="field w-52" list="hangi-marka" placeholder={tx("Marka")} aria-label={tx("Marka")} value={brand} onChange={(e) => setBrand(e.target.value)} /><datalist id="hangi-marka">{BRANDS.filter((b) => b.categories.includes(device.category)).map((b) => <option key={b.id} value={b.name.split(" / ")[0]} />)}</datalist>
            <input className="field w-64" placeholder={tx("Kutusunda yazan model")} aria-label={tx("Kutusunda yazan model")} value={model} onChange={(e) => setModel(e.target.value)} />
            <button type="submit" className="cap" disabled={!brand.trim()}>{tx("Bu adla kaydet")}</button></form>
          <p className="mb-4 text-dim">{tx("Aşağıdan fotoğrafına bas. Listede yoksa markayı ve modeli yazıp kaydet.")}</p>
          <div className="min-h-0 flex-1 overflow-y-auto">{list.length ? <ul className="grid auto-rows-max grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-4">{list.map((p) => <li key={p.handle}><button type="button" className="w-full cursor-pointer rounded-lg bg-tray p-3 text-left hover:bg-cap" onClick={() => pick(p)}><span className="block h-28 overflow-hidden"><ShopImage product={p} width={360} className="h-full w-full object-contain" fallback={<span />} /></span><span className="mt-2 block">{shortTitle(p)}</span></button></li>)}</ul>
            : <p className="text-dim">{ready ? tx("Bu adla bir model bulunamadı.") : tx("Önce markayı yaz.")}</p>}</div></>}
      </div>
    </dialog>
  );
}
