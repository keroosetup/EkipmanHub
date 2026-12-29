import { X } from "lucide-react";
import { useState } from "react";
import { JACK_ID } from "../../shared/audio-devices";
import { brandById, BRANDS, findBrand } from "../../shared/brands";
import { pairKey } from "../../shared/hex";
import { lang, tx } from "../../shared/i18n";
import { isListed } from "../../shared/offered";
import { isType, matchProduct, shortTitle, type Product } from "../../shared/products";
import type { Category, Device } from "../../shared/types";
import { answer, forgetKnown } from "../../state/choices";
import { pickOf, realDevices } from "../../state/devices";
import { getHub, useHub } from "../../state/hub";
import { notPlugged, type KnownDevice } from "../../state/known";
import { openDevice } from "../../state/view";
import { Dialog } from "../parts/Dialog";
import { GRID, ProductTile } from "./ProductTile";

const WHAT: Partial<Record<Category, string>> = { keyboard: tx("klavyeler"), mouse: tx("mouse'lar"), audio: tx("kulaklıklar"), mic: tx("mikrofonlar") };
const MAX = 24;
const lower = (text: string): string => text.toLocaleLowerCase("tr");
/** Takılı cihazlar, "bu bilgisayara takılanlar" listesinin anahtarıyla. */
function pluggedDevices(): ReadonlyMap<string, Device> {
  const s = getHub();
  return new Map(realDevices(s).map((d) => [d.id === JACK_ID ? `jack:${pickOf(s, d)?.handle ?? ""}` : pairKey(d), d]));
}

interface Props {
  device: Device;
  pick(p: Product): void;
  close(): void;
}
/**
 * Önce yalnızca bu bilgisayara takılmış cihazlar görünür; bütün modeller ancak ad yazılınca aranır.
 * Kayıtlı cihaza tıklayınca yalnızca o an takılıysa sayfası açılır.
 */
export function ProductPicker({ device, pick, close }: Props) {
  const { category } = device;
  const products = useHub((s) => s.products);
  const all = useHub((s) => s.known);
  useHub((s) => s.raw);
  useHub((s) => s.audio);
  const [query, setQuery] = useState("");
  /** Seçilen cihaz şu an kullanılamıyorsa nedeni. */
  const [away, setAway] = useState("");
  const plugged = pluggedDevices();
  const isJack = device.id === JACK_ID;
  /** Kimliği belli olan cihaza başka model verilemez; yalnızca modelini bildirmeyen cihazda listeden seçim yapılır. */
  const free = isJack || !device.brandId;

  const photoOf = (k: KnownDevice): Product | undefined => k.pick ?? matchProduct(products, { name: k.name, brand: brandById(k.brandId)?.name ?? null, category: k.category }) ?? undefined;
  const known = all.filter((k) => k.category === category).sort((a, b) => Number(plugged.has(b.key)) - Number(plugged.has(a.key)) || b.last - a.last);
  const savedAs = (p: Product): KnownDevice | undefined => known.find((k) => photoOf(k)?.handle === p.handle);

  const words = lower(query).split(/\s+/).filter(Boolean);
  const typed = query.trim().length > 1;
  const found = typed ? products.filter((p) => isType(category, p.type) && isListed(p) && words.every((w) => lower(p.title).includes(w))).slice(0, MAX) : [];

  const open = (k: KnownDevice): void => {
    const now = plugged.get(k.key);
    if (now) {
      close();
      openDevice(now.id);
    } else if (isJack && k.key.startsWith("jack:") && k.pick) pick(k.pick);
    else setAway(`${k.name}: ${notPlugged(k.category)}`);
  };
  const choose = (p: Product): void => {
    const saved = savedAs(p);
    if (free) pick(p);
    else if (saved) open(saved);
    else setAway(tx("{0}: {1} Bu bilgisayarda kayıtlı da değil.", shortTitle(p), notPlugged(category)));
  };
  const statusOf = (p: Product): string => {
    const saved = savedAs(p);
    if (!saved) return tx("Kayıtlı değil");
    return plugged.has(saved.key) ? tx("Şu an takılı") : tx("Kayıtlı, takılı değil");
  };
  const search = tx("Listede yoksa modelin adını yaz");
  return (
    <Dialog tall title={typed ? tx("Arama sonuçları") : tx("Bu bilgisayara takılan {0}", WHAT[category] ?? tx("cihazlar"))} close={close}>
      <input
        className="field mb-4 w-full"
        placeholder={search}
        aria-label={search}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setAway("");
        }}
      />
      {away && (
        <p role="status" className="mb-4 rounded-md bg-tray px-4 py-3 font-semibold text-amber">
          {away}
        </p>
      )}
      {!typed && free && !isJack && <NameForm device={device} close={close} />}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {typed && found.length > 0 && (
          <ul className={GRID}>
            {found.map((p) => (
              <li key={`${p.handle} ${p.image}`}>
                <ProductTile product={p} onPick={() => choose(p)}>
                  <span className={`block text-[13px] ${savedAs(p) ? "text-teal" : "text-dim"}`}>{statusOf(p)}</span>
                </ProductTile>
              </li>
            ))}
          </ul>
        )}
        {typed && !found.length && <p className="text-dim">{tx("Bu adla bir model bulunamadı.")}</p>}
        {!typed && known.length > 0 && (
          <ul className={GRID}>
            {known.map((k) => {
              const here = plugged.has(k.key);
              return (
                <li key={k.key} className="relative">
                  <ProductTile product={photoOf(k)} name={k.name} empty={tx("Fotoğrafı yok")} faded={!here} onPick={() => open(k)}>
                    <span className="block text-[13px] text-dim">{here ? tx("Şu an takılı") : tx("Takılı değil, son görülme: {0}", new Date(k.last).toLocaleDateString(lang()))}</span>
                  </ProductTile>
                  {!here && (
                    <button
                      type="button"
                      className="absolute right-2 top-2 grid size-8 cursor-pointer place-items-center rounded-md bg-desk/80 text-dim hover:text-legend"
                      title={tx("Listeden kaldır")}
                      aria-label={tx("{0} cihazını listeden kaldır", k.name)}
                      onClick={() => forgetKnown(k.key)}
                    >
                      <X size={15} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {!typed && !known.length && <p className="text-dim">{tx("Henüz kayıtlı cihaz yok. Taktığın her cihaz buraya kendiliğinden kaydedilir.")}</p>}
      </div>
    </Dialog>
  );
}
/** Markasını bildirmeyen cihaza elle ad verilir. */
function NameForm({ device, close }: { device: Device; close(): void }) {
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const save = (): void => {
    if (!brand.trim()) return;
    const name = `${brand.trim()} ${model.trim()}`.trim();
    answer(device, name, findBrand({ vendorId: 0, name, manufacturer: "" })?.id ?? null);
    close();
  };
  return (
    <form
      className="mb-5 rounded-lg bg-tray p-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <p>{tx("Takılı cihaz markasını bildirmiyor ({0}). Kutusundaki markayı ve modeli yazarsan hep bu adla tanınır.", device.name)}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <input className="field w-48" list="brand-names" placeholder={tx("Marka, örneğin Hawk")} aria-label={tx("Marka")} value={brand} onChange={(e) => setBrand(e.target.value)} />
        <datalist id="brand-names">
          {BRANDS.filter((b) => b.categories.some((c) => c === device.category)).map((b) => (
            <option key={b.id} value={b.name} />
          ))}
        </datalist>
        <input className="field w-48" placeholder={tx("Model, örneğin HK258")} aria-label={tx("Model")} value={model} onChange={(e) => setModel(e.target.value)} />
        <button type="submit" className="cap cap-main" disabled={!brand.trim()}>
          {tx("Kaydet")}
        </button>
      </div>
    </form>
  );
}
