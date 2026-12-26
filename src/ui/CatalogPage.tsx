import { useState } from "react";
import { brandHasDriver } from "../adapters/registry";
import { BRANDS, CATEGORY_TEXT, padOnly, type Brand } from "../core/catalog";
import type { Category } from "../core/types";
import { sameBrand } from "../core/products";
import { useHub } from "../core/store";
import { Caps } from "./parts";
import { ShopImage } from "./ShopImage";

export const brandStatus = (b: Brand) => brandHasDriver(b.id) ? { text: "Bazı modellerinin sürücüsü var", tone: "text-teal" } : b.kind === "passive" ? { text: "Ayarlanacak bağlantısı yok", tone: "text-dim" } : { text: "Tanınır, ayarı henüz yok", tone: "text-amber" };
export function CatalogPage() {
  const [q, setQ] = useState(""), [cat, setCat] = useState<Category | "all">("all"), [open, setOpen] = useState<Brand | null>(null);
  const products = useHub((s) => s.products);
  if (open) return <BrandProducts brand={open} back={() => setOpen(null)} />;
  const count = (b: Brand) => products.filter((p) => sameBrand(p, b.name)).length;
  const list = BRANDS.filter((b) => (cat === "all" || b.categories.includes(cat)) && b.name.toLocaleLowerCase("tr").includes(q.trim().toLocaleLowerCase("tr"))).sort((a, b) => a.name.localeCompare(b.name, "tr"));
  return (
    <>
      <h1 className="text-2xl font-semibold">Markalar</h1>
      <p className="mt-1 max-w-[75ch] text-dim">Switch, keycap, kulaklık pedi ve analog kablolu kulaklık gibi ürünler bilgisayara ayar bağlantısı kurmaz. Bunlar listede yalnızca bilgi olarak durur.</p>
      <div className="my-5 flex flex-wrap items-center gap-4"><input className="field w-60" placeholder="Marka ara" aria-label="Marka ara" value={q} onChange={(e) => setQ(e.target.value)} />
        <Caps label="Tür" options={[{ value: "all" as const, label: "Tümü" }, ...(Object.entries(CATEGORY_TEXT) as [Category, string][]).map(([value, label]) => ({ value, label }))]} value={cat} onPick={(v) => setCat(v)} /></div>
      {cat === "mousepad" ? <List onOpen={setOpen} count={count} items={list} /> : <>
        <List onOpen={setOpen} count={count} items={list.filter((b) => !padOnly(b))} />
        {list.some(padOnly) && <><h2 className="mt-10 text-lg font-semibold">Mousepad markaları</h2><p className="mb-2 text-dim">Yalnızca mousepad üretirler, cihaz listesine karışmasınlar diye ayrı durur.</p><List onOpen={setOpen} count={count} items={list.filter(padOnly)} /></>}</>}
      {!list.length && <p>Bu aramayla eşleşen marka yok. Cihazın yine de takılınca görünür, "Cihazı tanıt" ile ekleyebilirsin.</p>}
    </>
  );
}
function List({ items, onOpen, count }: { items: Brand[]; onOpen(b: Brand): void; count(b: Brand): number }) {
  if (!items.length) return null;
  return <><p className="mb-2 text-dim">{items.length} marka</p><ul className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-x-8">{items.map((b) => { const s = brandStatus(b), n = count(b); return <li key={b.id} className="border-b border-line/60"><button type="button" disabled={!n} className="w-full cursor-pointer px-1 py-2.5 text-left enabled:hover:bg-tray disabled:cursor-default" onClick={() => onOpen(b)}><b className="font-semibold">{b.name}</b><p className="text-[13px] text-dim">{b.categories.map((c) => CATEGORY_TEXT[c]).join(", ")}</p><p className={`text-[13px] ${s.tone}`}>{s.text}</p>{n > 0 && <p className="text-[13px] underline">{n} ürünü fotoğraflarıyla gör</p>}</button></li>; })}</ul></>;
}
function BrandProducts({ brand, back }: { brand: Brand; back(): void }) {
  const all = useHub((s) => s.products), list = all.filter((p) => sameBrand(p, brand.name)), [max, setMax] = useState(24);
  return <><button type="button" className="cap" onClick={back}>Tüm markalar</button><h1 className="mt-5 text-2xl font-semibold">{brand.name}</h1><p className="mb-5 text-dim">{list.length} ürün. Fotoğraflar wraithesports.com ürün listesinden.</p>
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-5">{list.slice(0, max).map((p) => <li key={p.handle}><div className="aspect-square rounded-lg bg-tray p-3"><ShopImage product={p} width={360} className="h-full w-full object-contain" fallback={<span className="grid h-full place-items-center text-dim">Fotoğraf yüklenemedi</span>} /></div><p className="mt-2">{p.title}</p></li>)}</ul>
    {list.length > max && <button type="button" className="cap mt-6" onClick={() => setMax(max + 24)}>Daha fazla göster</button>}</>;
}
