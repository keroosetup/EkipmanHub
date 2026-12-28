import { tx } from "../core/dil";
import { useState } from "react";
import { brandHasDriver } from "../adapters/registry";
import { BRANDS, GEAR_TEXT, type Brand, type Gear } from "../core/catalog";
import { sameBrand, shortTitle, TYPE, type Product } from "../core/products";
import { siteFor, sitesOf, type Site } from "../core/sites";
import { useHub } from "../core/store";
import { Caps, Tabs } from "./parts";
import { ShopImage } from "./ShopImage";

const soundOnly = (b: Brand) => b.categories.every((c) => c === "audio" || c === "mic");
export const brandStatus = (b: Brand) => brandHasDriver(b.id) ? { text: tx("Ayarları uygulamanın içinde"), tone: "text-teal" }
  : sitesOf(b.id).some((x) => !x.download) ? { text: tx("Ayar sayfası uygulamanın içinde açılır"), tone: "text-teal" }
  : b.kind === "wired" ? { text: tx("3,5 mm kulaklık, ses modları uygulamada çalışır"), tone: "text-teal" }
  : soundOnly(b) ? { text: b.categories.includes("audio") ? tx("Ses ayarları uygulamanın içinde") : tx("Mikrofon ayarları uygulamanın içinde"), tone: "text-teal" }
  : sitesOf(b.id).length ? { text: tx("Kendi Windows programıyla ayarlanır"), tone: "text-amber" }
  : b.id === "zowie" ? { text: tx("Program istemez, ayarı mouse'un üstündeki düğmelerden yapılır"), tone: "text-dim" }
  : b.categories.includes("audio") ? { text: tx("Kulaklığı ayarlanır, mouse ve klavyesinde Windows ayarları çalışır"), tone: "text-teal" }
  : { text: tx("Windows ayarları ve ortak ayar sayfaları çalışır"), tone: "text-dim" };
const GEAR = Object.entries(GEAR_TEXT) as [Gear, string][];
export function CatalogPage() {
  const [q, setQ] = useState(""), [cat, setCat] = useState<Gear | "all">("all"), [open, setOpen] = useState<Brand | null>(null);
  const products = useHub((s) => s.products);
  if (open) return <BrandProducts brand={open} back={() => setOpen(null)} />;
  const count = (b: Brand) => products.filter((p) => sameBrand(p, b.name)).length;
  const list = BRANDS.filter((b) => (cat === "all" || b.categories.includes(cat)) && b.name.toLocaleLowerCase("tr").includes(q.trim().toLocaleLowerCase("tr"))).sort((a, b) => a.name.localeCompare(b.name, "tr"));
  return (
    <>
      <h1 className="text-2xl font-semibold">{tx("Markalar")}</h1>
      <p className="mt-1 max-w-[75ch] text-dim">{tx("Klavye, mouse, kulaklık ve mikrofon üreten markalar.")}</p>
      <div className="my-5 flex flex-wrap items-center gap-4"><input className="field w-60" placeholder={tx("Marka ara")} aria-label={tx("Marka ara")} value={q} onChange={(e) => setQ(e.target.value)} />
        <Caps label={tx("Tür")} options={[{ value: "all" as const, label: tx("Tümü") }, ...GEAR.map(([value, label]) => ({ value, label }))]} value={cat} onPick={(v) => setCat(v)} /></div>
      {list.length ? <List onOpen={setOpen} count={count} items={list} /> : <p>{tx("Bu aramayla eşleşen marka yok. Cihazın yine de takılınca görünür, \"Cihazı tanıt\" ile ekleyebilirsin.")}</p>}
    </>
  );
}
function List({ items, onOpen, count }: { items: Brand[]; onOpen(b: Brand): void; count(b: Brand): number }) {
  return <><p className="mb-2 text-dim">{items.length}{" "}{tx("marka")}</p><ul className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-x-8">{items.map((b) => { const s = brandStatus(b), n = count(b); return <li key={b.id} className="border-b border-line/60"><button type="button" disabled={!n} className="w-full cursor-pointer px-1 py-2.5 text-left enabled:hover:bg-tray disabled:cursor-default" onClick={() => onOpen(b)}><b className="font-semibold">{b.name}</b><p className="text-[13px] text-dim">{b.categories.map((c) => GEAR_TEXT[c as Gear]).join(", ")}</p><p className={`text-[13px] ${s.tone}`}>{s.text}</p>{n > 0 && <p className="text-[13px] underline">{n}{" "}{tx("ürünü fotoğraflarıyla gör")}</p>}</button></li>; })}</ul></>;
}
const kindOf = (p: Product): Gear | null => (["keyboard", "mouse", "audio", "mic"] as const).find((c) => TYPE[c]!.test(p.type)) ?? null;
/** Bu modelin ayarı nerede: kulaklık ve mikrofon her zaman uygulamada, mouse ve klavye sürücüye veya sayfaya göre. */
function modelNote(brand: Brand, p: Product, s: Site | null) {
  const k = kindOf(p), sound = k === "audio" || k === "mic", inside = sound || brandHasDriver(brand.id) || (!!s && !s.download);
  return <p className={`text-[13px] ${inside ? "text-teal" : "text-dim"}`}>{k === "audio" ? tx("Ses modları uygulamada") : k === "mic" ? tx("Mikrofon ayarı uygulamada") : inside ? tx("Uygulamada ayarlanır") : s ? tx("Windows programı var") : tx("Windows ayarları çalışır")}</p>;
}
function BrandProducts({ brand, back }: { brand: Brand; back(): void }) {
  const all = useHub((s) => s.products), list = all.filter((p) => sameBrand(p, brand.name)), [max, setMax] = useState(24), fromStore = useHub((s) => s.fromStore), sites = sitesOf(brand.id).filter((s) => !fromStore || !s.download), [tab, setTab] = useState<"models" | "drivers">("models"), [kind, setKind] = useState<Gear | "all">("all");
  const kinds = GEAR.filter(([k]) => list.some((p) => kindOf(p) === k)), shown = kind === "all" ? list : list.filter((p) => kindOf(p) === kind);
  const of = (p: Product): Site | null => { const c = kindOf(p); return c ? siteFor(brand.id, c, p.title) : null; };
  return <><button type="button" className="cap" onClick={back}>{tx("Tüm markalar")}</button><h1 className="mt-5 text-2xl font-semibold">{brand.name}</h1><p className="mb-4 text-dim">{list.length}{" "}{tx("ürün. Fotoğraflar üreticinin veya mağazanın sitesinden iner.")}</p>
    {sites.length > 0 && <div className="mb-5"><Tabs tabs={[["models", tx("Modeller")], ["drivers", tx("Sürücüler")]] as const} tab={tab} onTab={(t) => setTab(t)} /></div>}
    {tab === "drivers" ? <ul className="grid gap-4">{sites.map((s) => { const names = [...new Set(list.filter((p) => of(p)?.key === s.key).map(shortTitle))]; return <li key={s.key} className="flex flex-wrap items-start gap-4 rounded-lg bg-tray p-5"><div className="min-w-0 flex-1 basis-80"><h2 className="text-lg font-semibold">{s.name}</h2><p className="text-dim">{s.download ? tx("Bu modeller tarayıcıdan ayarlanamıyor. Üreticinin Windows programı resmî sayfasından indirilir.") : tx("Cihazı takıp kartına basınca ayar sayfası uygulamanın içinde açılır.")}</p>{names.length > 0 && <p className="mt-2">{names.join(", ")}</p>}</div>{s.download && <button type="button" className="cap cap-main" onClick={() => void window.uph?.siteDownload(s.key)}>{tx("İndirme sayfasını aç")}</button>}</li>; })}</ul>
    : <>{kinds.length > 1 && <div className="mb-5"><Caps label={tx("Tür")} options={[{ value: "all" as const, label: tx("Tümü") }, ...kinds.map(([value, label]) => ({ value, label }))]} value={kind} onPick={(k) => { setKind(k); setMax(24); }} /></div>}<ul className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-5">{shown.slice(0, max).map((p) => { const s = of(p); return <li key={p.handle}><div className="aspect-square rounded-lg bg-tray p-3"><ShopImage product={p} width={360} className="h-full w-full object-contain" fallback={<span className="grid h-full place-items-center text-dim">{tx("Fotoğraf yükleniyor")}</span>} none={<span className="grid h-full place-items-center text-center text-dim">{tx("Bu modelin temiz fotoğrafı yok")}</span>} /></div><p className="mt-2">{shortTitle(p)}</p>{modelNote(brand, p, s)}</li>; })}</ul>
    {shown.length > max && <button type="button" className="cap mt-6" onClick={() => setMax(max + 24)}>{tx("Daha fazla göster")}</button>}</>}</>;
}
