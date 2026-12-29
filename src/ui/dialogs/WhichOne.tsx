import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { brandById, brandIn, BRANDS, findBrand, shownBrand, type Brand } from "../../shared/brands";
import { tx } from "../../shared/i18n";
import { answerName } from "../../shared/identify";
import { isListed, OFFERED } from "../../shared/offered";
import { isType, sameBrand, type Product } from "../../shared/products";
import { wrongReport } from "../../shared/reports";
import type { Category, Device } from "../../shared/types";
import { answer, forgetAnswer } from "../../state/choices";
import { useHub } from "../../state/hub";
import { Dialog } from "../parts/Dialog";
import { GRID, ProductTile } from "./ProductTile";
import { CopyReport } from "./Report";

const ASK: Partial<Record<Category, string>> = { keyboard: tx("Bu klavye hangisi?"), mouse: tx("Bu mouse hangisi?"), audio: tx("Bu kulaklık hangisi?"), mic: tx("Bu mikrofon hangisi?") };
const HEAD: Partial<Record<Category, string>> = { keyboard: tx("Klavye markaları"), mouse: tx("Mouse markaları"), audio: tx("Kulaklık markaları"), mic: tx("Mikrofon markaları") };
const MAX = 60;
const lower = (text: string): string => text.toLocaleLowerCase("tr");
const makes = (b: Brand, category: Category): boolean => b.categories.some((c) => c === category);
/** Bu türde ürünü olan markalar, alfabetik. */
const brandsFor = (category: Category): Brand[] => OFFERED.filter((b) => makes(b, category)).sort((a, b) => shownBrand(a).localeCompare(shownBrand(b), "tr"));
const brandOfProduct = (p: Product): string | null => brandIn(p.title)?.id ?? BRANDS.find((b) => sameBrand(p, b.name))?.id ?? null;

interface Props {
  device: Device;
  /** Kartta yazan, yanlış olduğu söylenen ad. */
  shown: string;
  /** Açılınca seçili gelecek marka. */
  brandId?: string;
  close(): void;
}
/** "Bu hangisi?" ve "Yanlış tanındı": kullanıcı doğru ürünü seçer, isterse raporu gönderir. */
export function WhichOne({ device, shown, brandId, close }: Props) {
  const version = useHub((s) => s.version);
  const [report, setReport] = useState("");
  const done = (name: string, id: string | null, photo?: Product): void => {
    setReport(wrongReport(device, name, shown, version));
    answer(device, name, id, photo);
  };
  return (
    <Dialog tall title={report ? tx("Kaydedildi") : (ASK[device.category] ?? tx("Bu hangisi?"))} close={close}>
      {report ? <Thanks report={report} /> : <Choose device={device} brandId={brandId} done={done} close={close} />}
    </Dialog>
  );
}
const Thanks = ({ report }: { report: string }) => (
  <div className="min-h-0 flex-1 overflow-y-auto">
    <p className="max-w-[70ch]">{tx("Bu cihaz bu bilgisayarda artık seçtiğin adla tanınacak.")}</p>
    <p className="mt-2 max-w-[70ch] text-dim">{tx("Herkeste doğru tanınması için raporu gönder. Sen basmadan hiçbir yere gitmez, seri numarası yazmaz.")}</p>
    <pre className="mt-4 whitespace-pre-wrap break-all rounded-lg bg-tray p-4 text-[13px] select-text">{report}</pre>
    <CopyReport report={report} />
  </div>
);

interface ChooseProps {
  device: Device;
  brandId: string | undefined;
  done(name: string, brandId: string | null, photo?: Product): void;
  close(): void;
}
function Choose({ device, brandId, done, close }: ChooseProps) {
  const { category } = device;
  const products = useHub((s) => s.products);
  const [brand, setBrand] = useState(() => {
    const first = brandById(brandId);
    return first ? shownBrand(first) : "";
  });
  const [model, setModel] = useState("");
  const field = useRef<HTMLInputElement>(null);

  const typedBrand = brand.trim();
  const found = typedBrand ? findBrand({ vendorId: 0, name: brand, manufacturer: "" }) : null;
  const own = found && makes(found, category) ? found : null;
  /** Yazılan marka var ama bu türde ürünü yok. */
  const foreign = !!found && !own;
  const ready = !!own || (!foreign && model.trim().length > 1);
  const words = lower(model).split(/\s+/).filter(Boolean);
  const fits = (p: Product): boolean => isType(category, p.type) && (!own || sameBrand(p, own.name) || brandIn(p.title)?.id === own.id) && words.every((w) => lower(p.title).includes(w)) && isListed(p);
  const list = ready ? products.filter(fits).slice(0, MAX) : [];

  const pick = (p: Product): void => {
    const id = own?.id ?? brandOfProduct(p);
    done(answerName(p, id), id, p);
  };
  const clear = (): void => {
    setBrand("");
    setModel("");
    field.current?.focus();
  };
  return (
    <>
      <form
        className="mb-4 flex flex-wrap gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (typedBrand) done(`${typedBrand} ${model.trim()}`.trim(), found?.id ?? null);
        }}
      >
        <span className="relative w-52">
          <input ref={field} className="field w-full pr-10" placeholder={tx("Marka")} aria-label={tx("Marka")} value={brand} onChange={(e) => setBrand(e.target.value)} />
          {brand && (
            <button type="button" className="absolute inset-y-0 right-0 grid w-10 cursor-pointer place-items-center text-dim hover:text-legend" title={tx("Markayı sıfırla")} aria-label={tx("Markayı sıfırla")} onClick={clear}>
              <X size={16} />
            </button>
          )}
        </span>
        <input className="field w-64" placeholder={tx("Kutusunda yazan model")} aria-label={tx("Kutusunda yazan model")} value={model} onChange={(e) => setModel(e.target.value)} />
        <button type="submit" className="cap" disabled={!typedBrand}>
          {tx("Bu adla kaydet")}
        </button>
        {device.chosen && (
          <button
            type="button"
            className="cap"
            onClick={() => {
              forgetAnswer(device);
              close();
            }}
          >
            {tx("Verdiğim adı sil")}
          </button>
        )}
      </form>
      <p className="mb-4 text-dim">{tx("Soldan markayı seç, sonra fotoğrafına bas. Listede yoksa markayı ve modeli yazıp kaydet.")}</p>
      <div className="flex min-h-0 flex-1 gap-5">
        <BrandList
          category={category}
          typed={typedBrand}
          own={own?.id ?? null}
          foreign={foreign}
          onPick={(name) => {
            setBrand(name);
            setModel("");
          }}
        />
        <div className="min-h-0 flex-1 overflow-y-auto">
          {list.length > 0 ? (
            <ul className={GRID}>
              {list.map((p) => (
                <li key={`${p.handle} ${p.image}`}>
                  <ProductTile product={p} onPick={() => pick(p)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-dim">{ready ? tx("Bu adla bir model bulunamadı.") : tx("Önce markayı seç.")}</p>
          )}
        </div>
      </div>
    </>
  );
}

interface BrandListProps {
  category: Category;
  typed: string;
  own: string | null;
  foreign: boolean;
  onPick(name: string): void;
}
/** Marka sütunu. Seçili marka varken liste daralmaz: kaydırıp başka markaya geçilebilir. Yalnızca elle yazılırken süzülür. */
function BrandList({ category, typed, own, foreign, onPick }: BrandListProps) {
  const side = useRef<HTMLUListElement>(null);
  const [all] = useState(() => brandsFor(category));
  const isTyped = (b: Brand): boolean => lower(shownBrand(b)) === lower(typed);
  const exact = all.some(isTyped);
  const list = !typed || exact ? all : all.filter((b) => lower(`${b.name} ${shownBrand(b)}`).includes(lower(typed)));
  // Seçili marka listenin ortasına gelir; marka silinince liste başa döner.
  useEffect(() => {
    const element = side.current;
    if (!element) return;
    const on = own ? element.querySelector<HTMLElement>("[aria-pressed=true]") : null;
    if (on) element.scrollTop = on.offsetTop - element.clientHeight / 2 + on.clientHeight / 2;
    else if (!typed) element.scrollTop = 0;
  }, [own, typed]);
  return (
    <div className="flex w-52 shrink-0 flex-col">
      <h3 className="mb-2 font-semibold">{HEAD[category] ?? tx("Markalar")}</h3>
      <ul ref={side} aria-label={tx("Markalar")} className="relative min-h-0 flex-1 overflow-y-auto rounded-lg bg-tray p-2">
        {list.map((b) => {
          const on = isTyped(b) || own === b.id;
          return (
            <li key={b.id}>
              <button type="button" aria-pressed={on} className={`w-full cursor-pointer rounded-md px-3 py-1.5 text-left ${on ? "bg-legend font-semibold text-desk" : "hover:bg-cap"}`} onClick={() => onPick(shownBrand(b))}>
                {shownBrand(b)}
              </button>
            </li>
          );
        })}
        {!list.length && <li className="px-3 py-1.5 text-dim">{foreign ? tx("Bu marka bu türün listesinde yok. Eminsen modeli yazıp kaydedebilirsin.") : tx("Listede yok, yine de yazıp kaydedebilirsin.")}</li>}
      </ul>
    </div>
  );
}
