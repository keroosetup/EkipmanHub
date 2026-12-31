import { useLayoutEffect, useRef, useState } from "react";
import { GEAR_TEXT, type Brand } from "../../shared/brands";
import { brandHasDriver } from "../../shared/driver-brands";
import { tx } from "../../shared/i18n";
import { gearOf, OFFERED, offers } from "../../shared/offered";
import { sameBrand, shortTitle, type Product } from "../../shared/products";
import { siteFor, sitesOf, type Site } from "../../shared/sites";
import { GEARS, type Gear } from "../../shared/types";
import { useHub } from "../../state/hub";
import { Caps, type Option } from "../parts/basic";
import { ShopImage } from "../parts/ShopImage";
import { Tabs } from "../parts/Tabs";

interface Status {
  text: string;
  tone: "text-teal" | "text-dim";
}
/** Bu markanın ayarları uygulamada nereden yapılır? */
export function brandStatus(b: Brand): Status {
  const has = (gear: Gear): boolean => b.categories.includes(gear);
  const soundOnly = !has("keyboard") && !has("mouse");
  if (brandHasDriver(b.id)) return { text: tx("Ayarları uygulamanın içinde"), tone: "text-teal" };
  if (sitesOf(b.id).some((s) => !s.download)) return { text: tx("Ayar sayfası uygulamanın içinde açılır"), tone: "text-teal" };
  if (b.wired) return { text: tx("3,5 mm kulaklık, ses modları uygulamada çalışır"), tone: "text-teal" };
  if (soundOnly) return { text: has("audio") ? tx("Ses ayarları uygulamanın içinde") : tx("Mikrofon ayarları uygulamanın içinde"), tone: "text-teal" };
  if (b.id === "zowie") return { text: tx("Program istemez, ayarı mouse'un üstündeki düğmelerden yapılır"), tone: "text-dim" };
  if (sitesOf(b.id).length > 0) return { text: tx("Kendi programı var, cihazın sayfasından açılır"), tone: "text-dim" };
  if (has("audio")) return { text: tx("Kulaklığı ayarlanır, mouse ve klavyesinde Windows ayarları çalışır"), tone: "text-teal" };
  return { text: tx("Windows ayarları ve ortak ayar sayfaları çalışır"), tone: "text-dim" };
}
type Filter = Gear | "all";
const filters = (gears: readonly Gear[]): Option<Filter>[] => [{ value: "all", label: tx("Tümü") }, ...gears.map((g) => ({ value: g, label: GEAR_TEXT[g] }))];
const productsOf = (all: readonly Product[], b: Brand): Product[] => all.filter((p) => sameBrand(p, b.name) && offers(b.id, p));
const lower = (text: string): string => text.toLocaleLowerCase("tr");

/** Kayan alan: sayfanın kendisi. */
const pageOf = (element: HTMLElement | null): HTMLElement | null => element?.closest("main") ?? null;

export function CatalogPage() {
  const [open, setOpen] = useState<Brand | null>(null);
  const box = useRef<HTMLDivElement>(null);
  /** Marka açılırken listenin kaldığı yer; geri dönünce oradan sürer. */
  const place = useRef(0);
  useLayoutEffect(() => {
    pageOf(box.current)?.scrollTo(0, open ? 0 : place.current);
  }, [open]);
  const [query, setQuery] = useState("");
  const [gear, setGear] = useState<Filter>("all");
  return (
    <div ref={box}>
      {open ? (
        <BrandPage brand={open} back={() => setOpen(null)} />
      ) : (
        <BrandTable
          query={query}
          gear={gear}
          onQuery={setQuery}
          onGear={setGear}
          onOpen={(brand) => {
            place.current = pageOf(box.current)?.scrollTop ?? 0;
            setOpen(brand);
          }}
        />
      )}
    </div>
  );
}
interface TableProps {
  query: string;
  gear: Filter;
  onQuery(query: string): void;
  onGear(gear: Filter): void;
  onOpen(brand: Brand): void;
}
function BrandTable({ query, gear, onQuery, onGear, onOpen }: TableProps) {
  const products = useHub((s) => s.products);
  const list = OFFERED.filter((b) => (gear === "all" || b.categories.includes(gear)) && lower(b.name).includes(lower(query.trim()))).sort((a, b) => a.name.localeCompare(b.name, "tr"));
  return (
    <>
      <h1 className="text-2xl font-semibold">{tx("Markalar")}</h1>
      <p className="mt-1 max-w-[75ch] text-dim">{tx("Uygulamanın tanıdığı klavye, mouse, kulaklık ve mikrofon markaları.")}</p>
      <div className="my-5 flex flex-wrap items-center gap-4">
        <input className="field w-60" placeholder={tx("Marka ara")} aria-label={tx("Marka ara")} value={query} onChange={(e) => onQuery(e.target.value)} />
        <Caps<Filter> label={tx("Tür")} options={filters(GEARS)} value={gear} onPick={onGear} />
      </div>
      {list.length ? (
        <>
          <p className="mb-2 text-dim">{tx("{0} marka", list.length)}</p>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-x-8">
            {list.map((b) => (
              <BrandRow key={b.id} brand={b} count={productsOf(products, b).length} onOpen={() => onOpen(b)} />
            ))}
          </ul>
        </>
      ) : (
        <p>{tx("Bu aramayla eşleşen marka yok. Cihazın takılınca yine de görünür, kartından markasını ve modelini yazabilirsin.")}</p>
      )}
    </>
  );
}
function BrandRow({ brand, count, onOpen }: { brand: Brand; count: number; onOpen(): void }) {
  const status = brandStatus(brand);
  return (
    <li className="border-b border-line/60">
      <button type="button" disabled={!count} className="w-full cursor-pointer px-1 py-2.5 text-left enabled:hover:bg-tray disabled:cursor-default" onClick={onOpen}>
        <b className="font-semibold">{brand.name}</b>
        <p className="text-[13px] text-dim">{brand.categories.map((c) => GEAR_TEXT[c]).join(", ")}</p>
        <p className={`text-[13px] ${status.tone}`}>{status.text}</p>
        {count > 0 && <p className="text-[13px] underline">{tx("{0} ürünü fotoğraflarıyla gör", count)}</p>}
      </button>
    </li>
  );
}

const PAGE = 24;
const BRAND_TABS = [
  ["models", tx("Modeller")],
  ["drivers", tx("Sürücüler")],
] as const;
type BrandTab = (typeof BRAND_TABS)[number][0];
function BrandPage({ brand, back }: { brand: Brand; back(): void }) {
  const products = useHub((s) => s.products);
  const [tab, setTab] = useState<BrandTab>("models");
  const list = productsOf(products, brand);
  const sites = sitesOf(brand.id).filter((s) => !s.download);
  /** Bu modelin üretici sayfası. */
  const siteOf = (p: Product): Site | null => {
    const gear = gearOf(p);
    return gear ? siteFor(brand.id, gear, p.title) : null;
  };
  return (
    <>
      <button type="button" className="cap" onClick={back}>
        {tx("Tüm markalar")}
      </button>
      <h1 className="mt-5 text-2xl font-semibold">{brand.name}</h1>
      <p className="mb-4 text-dim">{tx("{0} ürün. Fotoğraflar üreticinin veya mağazanın sitesinden iner.", list.length)}</p>
      {sites.length > 0 && (
        <div className="mb-5">
          <Tabs<BrandTab> tabs={BRAND_TABS} tab={tab} onTab={setTab} />
        </div>
      )}
      {tab === "drivers" ? <Drivers sites={sites} list={list} siteOf={siteOf} /> : <Models brand={brand} list={list} siteOf={siteOf} />}
    </>
  );
}
interface ListProps {
  list: readonly Product[];
  siteOf(p: Product): Site | null;
}
function Drivers({ sites, list, siteOf }: ListProps & { sites: readonly Site[] }) {
  return (
    <ul className="grid gap-4">
      {sites.map((site) => {
        const names = [...new Set(list.filter((p) => siteOf(p)?.key === site.key).map(shortTitle))];
        return (
          <li key={site.key} className="flex flex-wrap items-start gap-4 rounded-lg bg-tray p-5">
            <div className="min-w-0 flex-1 basis-80">
              <h2 className="text-lg font-semibold">{site.name}</h2>
              <p className="text-dim">{tx("Cihazı takıp kartına basınca ayar sayfası uygulamanın içinde açılır.")}</p>
              {names.length > 0 && <p className="mt-2">{names.join(", ")}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
function Models({ brand, list, siteOf }: ListProps & { brand: Brand }) {
  const [gear, setGear] = useState<Filter>("all");
  const [max, setMax] = useState(PAGE);
  const gears = GEARS.filter((g) => list.some((p) => gearOf(p) === g));
  const shown = gear === "all" ? list : list.filter((p) => gearOf(p) === gear);
  return (
    <>
      {gears.length > 1 && (
        <div className="mb-5">
          <Caps<Filter>
            label={tx("Tür")}
            options={filters(gears)}
            value={gear}
            onPick={(g) => {
              setGear(g);
              setMax(PAGE);
            }}
          />
        </div>
      )}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-5">
        {shown.slice(0, max).map((p) => (
          <li key={`${p.handle} ${p.image}`}>
            <div className="aspect-square rounded-lg bg-tray p-3">
              <ShopImage
                product={p}
                width={360}
                className="h-full w-full object-contain"
                fallback={<span className="grid h-full place-items-center text-dim">{tx("Fotoğraf yükleniyor")}</span>}
                none={<span className="grid h-full place-items-center text-center text-dim">{tx("Bu modelin temiz fotoğrafı yok")}</span>}
              />
            </div>
            <p className="mt-2">{shortTitle(p)}</p>
            <ModelNote brand={brand} product={p} site={siteOf(p)} />
          </li>
        ))}
      </ul>
      {shown.length > max && (
        <button type="button" className="cap mt-6" onClick={() => setMax(max + PAGE)}>
          {tx("Daha fazla göster")}
        </button>
      )}
    </>
  );
}
/** Bu modelin ayarı nerede: kulaklık ve mikrofon her zaman uygulamada, mouse ve klavye sürücüye veya sayfaya göre. */
function ModelNote({ brand, product, site }: { brand: Brand; product: Product; site: Site | null }) {
  const gear = gearOf(product);
  const inside = brandHasDriver(brand.id) || (!!site && !site.download);
  if (gear === "audio") return <p className="text-[13px] text-teal">{tx("Ses modları uygulamada")}</p>;
  if (gear === "mic") return <p className="text-[13px] text-teal">{tx("Mikrofon ayarı uygulamada")}</p>;
  return <p className={`text-[13px] ${inside ? "text-teal" : "text-dim"}`}>{inside ? tx("Uygulamada ayarlanır") : site ? tx("Kendi programıyla ayarlanır") : tx("Windows ayarları çalışır")}</p>;
}
