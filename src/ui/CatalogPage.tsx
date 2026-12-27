import { tx } from "../core/dil";
import { useState } from "react";
import { brandHasDriver } from "../adapters/registry";
import { BRANDS, CATEGORY_TEXT, padOnly, type Brand } from "../core/catalog";
import type { Category } from "../core/types";
import { sameBrand, shortTitle, TYPE, type Product } from "../core/products";
import { siteFor, sitesOf, type Site } from "../core/sites";
import { useHub } from "../core/store";
import { Caps, Tabs } from "./parts";
import { ShopImage } from "./ShopImage";

export const brandStatus = (b: Brand) => brandHasDriver(b.id) ? { text: tx("Bazı modellerinin sürücüsü var"), tone: "text-teal" } : sitesOf(b.id).some((x) => !x.download) ? { text: tx("Ayar sayfası uygulamanın içinde açılır"), tone: "text-teal" } : sitesOf(b.id).length ? { text: tx("Kendi Windows programıyla ayarlanır"), tone: "text-amber" } : b.id === "zowie" ? { text: tx("Program istemez, ayarı mouse'un üstündeki düğmelerden yapılır"), tone: "text-dim" } : b.kind === "passive" ? { text: tx("Ayarlanacak bağlantısı yok"), tone: "text-dim" } : b.categories.every((c) => c === "audio" || c === "mic") ? { text: tx("Ses ayarları uygulamanın içinde"), tone: "text-teal" } : b.categories.includes("audio") ? { text: tx("Kulaklığı ayarlanır, mouse ve klavyesi yalnızca tanınır"), tone: "text-teal" } : { text: tx("Tanınır, ayarı henüz yok"), tone: "text-amber" };
export function CatalogPage() {
  const [q, setQ] = useState(""), [cat, setCat] = useState<Category | "all">("all"), [open, setOpen] = useState<Brand | null>(null);
  const products = useHub((s) => s.products);
  if (open) return <BrandProducts brand={open} back={() => setOpen(null)} />;
  const count = (b: Brand) => products.filter((p) => sameBrand(p, b.name)).length;
  const list = BRANDS.filter((b) => (cat === "all" || b.categories.includes(cat)) && b.name.toLocaleLowerCase("tr").includes(q.trim().toLocaleLowerCase("tr"))).sort((a, b) => a.name.localeCompare(b.name, "tr"));
  return (
    <>
      <h1 className="text-2xl font-semibold">{tx("Markalar")}</h1>
      <p className="mt-1 max-w-[75ch] text-dim">{tx("Switch, keycap, kulaklık pedi ve analog kablolu kulaklık gibi ürünler bilgisayara ayar bağlantısı kurmaz. Bunlar listede yalnızca bilgi olarak durur.")}</p>
      <div className="my-5 flex flex-wrap items-center gap-4"><input className="field w-60" placeholder={tx("Marka ara")} aria-label={tx("Marka ara")} value={q} onChange={(e) => setQ(e.target.value)} />
        <Caps label={tx("Tür")} options={[{ value: "all" as const, label: tx("Tümü") }, ...(Object.entries(CATEGORY_TEXT) as [Category, string][]).map(([value, label]) => ({ value, label }))]} value={cat} onPick={(v) => setCat(v)} /></div>
      {cat === "mousepad" ? <List onOpen={setOpen} count={count} items={list} /> : <>
        <List onOpen={setOpen} count={count} items={list.filter((b) => !padOnly(b))} />
        {list.some(padOnly) && <><h2 className="mt-10 text-lg font-semibold">{tx("Mousepad markaları")}</h2><p className="mb-2 text-dim">{tx("Yalnızca mousepad üretirler, cihaz listesine karışmasınlar diye ayrı durur.")}</p><List onOpen={setOpen} count={count} items={list.filter(padOnly)} /></>}</>}
      {!list.length && <p>{tx("Bu aramayla eşleşen marka yok. Cihazın yine de takılınca görünür, \"Cihazı tanıt\" ile ekleyebilirsin.")}</p>}
    </>
  );
}
function List({ items, onOpen, count }: { items: Brand[]; onOpen(b: Brand): void; count(b: Brand): number }) {
  if (!items.length) return null;
  return <><p className="mb-2 text-dim">{items.length}{" "}{tx("marka")}</p><ul className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-x-8">{items.map((b) => { const s = brandStatus(b), n = count(b); return <li key={b.id} className="border-b border-line/60"><button type="button" disabled={!n} className="w-full cursor-pointer px-1 py-2.5 text-left enabled:hover:bg-tray disabled:cursor-default" onClick={() => onOpen(b)}><b className="font-semibold">{b.name}</b><p className="text-[13px] text-dim">{b.categories.map((c) => CATEGORY_TEXT[c]).join(", ")}</p><p className={`text-[13px] ${s.tone}`}>{s.text}</p>{n > 0 && <p className="text-[13px] underline">{n}{" "}{tx("ürünü fotoğraflarıyla gör")}</p>}</button></li>; })}</ul></>;
}
const kindOf = (p: Product): Category | null => (["keyboard", "mouse", "audio"] as const).find((c) => TYPE[c]!.test(p.type)) ?? null;
function BrandProducts({ brand, back }: { brand: Brand; back(): void }) {
  const all = useHub((s) => s.products), list = all.filter((p) => sameBrand(p, brand.name)), [max, setMax] = useState(24), fromStore = useHub((s) => s.fromStore), sites = sitesOf(brand.id).filter((s) => !fromStore || !s.download), [tab, setTab] = useState<"models" | "drivers">("models");
  const of = (p: Product): Site | null => { const c = kindOf(p); return c ? siteFor(brand.id, c, p.title) : null; };
  return <><button type="button" className="cap" onClick={back}>{tx("Tüm markalar")}</button><h1 className="mt-5 text-2xl font-semibold">{brand.name}</h1><p className="mb-4 text-dim">{list.length}{" "}{tx("ürün. Fotoğraflar üreticinin veya mağazanın sitesinden iner.")}</p>
    {sites.length > 0 && <div className="mb-5"><Tabs tabs={[["models", tx("Modeller")], ["drivers", tx("Sürücüler")]] as const} tab={tab} onTab={(t) => setTab(t)} /></div>}
    {tab === "drivers" ? <ul className="grid gap-4">{sites.map((s) => { const names = [...new Set(list.filter((p) => of(p)?.key === s.key).map(shortTitle))]; return <li key={s.key} className="flex flex-wrap items-start gap-4 rounded-lg bg-tray p-5"><div className="min-w-0 flex-1 basis-80"><h2 className="text-lg font-semibold">{s.name}</h2><p className="text-dim">{s.download ? tx("Bu modeller tarayıcıdan ayarlanamıyor. Üreticinin Windows programı resmî sayfasından indirilir.") : tx("Cihazı takıp kartına basınca ayar sayfası uygulamanın içinde açılır.")}</p>{names.length > 0 && <p className="mt-2">{names.join(", ")}</p>}</div>{s.download && <button type="button" className="cap cap-main" onClick={() => void window.uph?.siteDownload(s.key)}>{tx("İndirme sayfasını aç")}</button>}</li>; })}</ul>
    : <><ul className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-5">{list.slice(0, max).map((p) => { const s = of(p); return <li key={p.handle}><div className="aspect-square rounded-lg bg-tray p-3"><ShopImage product={p} width={360} className="h-full w-full object-contain" fallback={<span className="grid h-full place-items-center text-dim">{tx("Fotoğraf yükleniyor")}</span>} none={<span className="grid h-full place-items-center text-center text-dim">{tx("Bu modelin temiz fotoğrafı yok")}</span>} /></div><p className="mt-2">{shortTitle(p)}</p>{s && <p className={`text-[13px] ${s.download ? "text-dim" : "text-teal"}`}>{s.download ? tx("Windows programı var") : tx("Uygulamada ayarlanır")}</p>}</li>; })}</ul>
    {list.length > max && <button type="button" className="cap mt-6" onClick={() => setMax(max + 24)}>{tx("Daha fazla göster")}</button>}</>}</>;
}
