import { EyeOff, RotateCcw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { JACK_ID } from "../../shared/audio-devices";
import { brandById, brandIn, BRANDS, shownBrand, type Brand } from "../../shared/brands";
import { tx } from "../../shared/i18n";
import { answerName } from "../../shared/identify";
import { inColor, matchProduct, sameBrand, swatch, type Product } from "../../shared/products";
import { isPointing, type Category, type Device, type Transport } from "../../shared/types";
import { answer, forgetAnswer, setColor, setHidden, setPick } from "../../state/choices";
import { pickOf } from "../../state/devices";
import { getHub, useHub, type LiveSession } from "../../state/hub";
import { shownName } from "../../state/names";
import { openDevice } from "../../state/view";
import { ProductPicker } from "../dialogs/ProductPicker";
import { WhichOne } from "../dialogs/WhichOne";
import { Demo } from "../parts/basic";
import { DeviceArt } from "../parts/DeviceArt";
import { ShopImage } from "../parts/ShopImage";

const OPEN: Partial<Record<Category, string>> = { mouse: tx("Mouse ayarları"), keyboard: tx("Klavye ayarları"), audio: tx("Kulaklık ayarları"), mic: tx("Mikrofon ayarları") };
const LINK: Record<Transport, string> = {
  "usb-wired": tx("Kabloyla takılı"),
  usb: tx("USB ile takılı"),
  "dongle-24ghz": tx("2.4 GHz alıcı takılı"),
  bluetooth: tx("Bluetooth ile bağlı"),
  "virtual-mock": tx("Sanal cihaz"),
};
/** Demo mouse kartında görünen fotoğraf. */
const DEMO_PRODUCT = "WLMouse Beast X";

interface Facts {
  brand: Brand | null;
  pick: Product | undefined;
  session: LiveSession | undefined;
  /** Markasını hiçbir yerden öğrenemediğimiz klavye veya mouse. */
  nameless: boolean;
}
/** Kartın altındaki açıklama: marka, bağlantı ve pil. */
function describe(d: Device, { brand, pick, session, nameless }: Facts): string {
  if (d.demo) return tx("Sanal cihaz, gerçek donanımı değiştirmez");
  const status = session?.status;
  const link = LINK[d.transport];
  const place = d.id === JACK_ID ? (pick ? tx("3,5 mm girişte") : tx("Modelini seçince fotoğrafı gelir")) : nameless ? tx("Markasını bildirmiyor") : d.maybe && !status ? tx("{0}, markası bağlanınca yazılır", link) : link;
  const parts = [...(brand ? [brand.name] : []), place];
  if (d.bodies) parts.push(tx("{0} tane takılı, ayırt edilemiyor", d.bodies));
  if (status?.batteryPercent != null) parts.push(tx("pil %{0}", status.batteryPercent));
  else if (session?.error) parts.push(tx("yanıt vermiyor (uykuda olabilir)"));
  return parts.join(", ");
}
/** Kartta fotoğrafı görünen ürün: kullanıcının seçtiği, yoksa adıyla eşleşen. */
function useProduct(device: Device, name: string, brand: Brand | null, pick: Product | undefined): Product | null {
  const products = useHub((s) => s.products);
  const { photo, category } = device;
  const wanted = device.demo && category === "mouse" ? DEMO_PRODUCT : name;
  const brandName = brand?.name ?? null;
  return useMemo(() => pick ?? photo ?? matchProduct(products, { name: wanted, brand: brandName, category }), [products, wanted, brandName, pick, photo, category]);
}
interface Props {
  device: Device;
  /** Tek kart: geniş. */
  wide: boolean;
  /** İkiden çok kart: alçak. */
  compact: boolean;
}
export function DeviceCard({ device, wide, compact }: Props) {
  const key = device.id;
  const brand = brandById(device.brandId);
  const session = useHub((s) => s.sessions[device.id]);
  const pick = useHub((s) => pickOf(s, device));
  const color = useHub((s) => s.colors[key]);
  const name = useHub((s) => shownName(device, s));
  const nameless = !device.demo && !brand && !device.maybe && !pick && !session?.status && isPointing(device.category) && !device.chosen;

  const { category } = device;
  const base = useProduct(device, name, brand, pick);
  const product = base && inColor(base, color);
  const height = wide ? "h-72" : compact ? "h-44" : "h-60";
  const inset = category === "keyboard" ? (product ? "p-2" : "p-8") : compact ? "p-4" : "px-8 py-6";
  return (
    <li className={`card group relative flex flex-col overflow-hidden rounded-xl border border-line bg-tray hover:border-teal ${wide ? "w-[760px] max-w-full" : "w-[calc(50%-12px)] min-w-[400px] max-w-[600px]"}`}>
      <button type="button" className="flex flex-1 cursor-pointer flex-col text-left" onClick={() => openDevice(device.id)}>
        <span className={`block w-full overflow-hidden bg-capedge/50 ${inset} ${height}`}>
          {product ? <ShopImage product={product} width={1400} className="h-full w-full object-contain" fallback={<DeviceArt device={device} />} /> : <DeviceArt device={device} />}
        </span>
        <span className="flex w-full flex-1 items-center gap-4 border-t border-line p-5">
          <span className="min-w-0 flex-1">
            <b className="flex items-center gap-2 text-xl font-semibold">
              <span className="truncate">{name}</span>
              {device.demo && <Demo />}
            </b>
            <span className="block text-dim">{describe(device, { brand, pick, session, nameless })}</span>
          </span>
          <span className="cap cap-main shrink-0">{OPEN[category]}</span>
        </span>
      </button>
      {base?.colors && <Colors base={base} current={product?.image} label={tx("{0} rengi", name)} onPick={(c) => setColor(key, c)} />}
      <CardTools device={device} pick={pick} overPhoto={!!product} />
      {!device.demo && device.id !== JACK_ID && !device.internal && <Identity device={device} name={name} nameless={nameless} picked={!!pick} hasPhoto={!!base} />}
    </li>
  );
}
/** Ürünün satıldığı renkler; seçilen renk karttaki fotoğrafı değiştirir. */
function Colors({ base, current, label, onPick }: { base: Product; current: string | undefined; label: string; onPick(name: string): void }) {
  const shade = base.colors?.find((c) => c.image === current)?.name;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2.5 px-5 pb-4">
      {base.colors?.map((c) => {
        const paint = swatch(c.name);
        const on = shade === c.name;
        return (
          <button
            key={c.name}
            type="button"
            title={c.name}
            aria-label={c.name}
            aria-pressed={on}
            onClick={() => onPick(c.name)}
            className={`size-8 shrink-0 cursor-pointer overflow-hidden rounded-full border border-line p-0 ${on ? "outline-2 outline-offset-2 outline-teal" : ""}`}
            style={paint ? { background: paint } : undefined}
          >
            {!paint && <ShopImage product={{ ...base, image: c.image }} width={360} className="h-full w-full object-cover" fallback={<span />} />}
          </button>
        );
      })}
      <span className="ml-1 text-dim">{shade}</span>
    </div>
  );
}
const TOOL = "grid size-9 cursor-pointer place-items-center rounded-md bg-desk/80 text-dim hover:text-legend";
/** Sağ üstteki küçük düğmeler: gizle, takılan cihazlar, seçimi kaldır. */
function CardTools({ device, pick, overPhoto }: { device: Device; pick: Product | undefined; overPhoto: boolean }) {
  const [choosing, setChoosing] = useState(false);
  const hasProducts = useHub((s) => s.products.length > 0);
  const { name, category } = device;
  const choose = (p: Product): void => {
    setChoosing(false);
    if (device.id === JACK_ID) {
      setPick(device.id, p);
      return;
    }
    const id = brandIn(p.title)?.id ?? BRANDS.find((b) => sameBrand(p, b.name))?.id ?? null;
    answer(device, answerName(p, id), id, p);
  };
  const reset = (): void => {
    if (pick) setPick(device.id, null);
    if (device.chosen) forgetAnswer(device);
  };
  return (
    <>
      <span className={`absolute right-3 top-3 flex gap-2 ${overPhoto ? "opacity-0 group-hover:opacity-100 focus-within:opacity-100" : ""}`}>
        {(category === "audio" || category === "mic") && (
          <button type="button" className={TOOL} title={tx("Bu kartı gizle")} aria-label={tx("{0} kartını gizle", name)} onClick={() => setHidden([...getHub().hidden, device.id])}>
            <EyeOff size={17} />
          </button>
        )}
        {hasProducts && (
          <button type="button" className={TOOL} title={tx("Takılan cihazlar")} aria-label={tx("{0} için takılan cihazlar listesi", name)} onClick={() => setChoosing(true)}>
            <Search size={17} />
          </button>
        )}
        {(pick || device.chosen) && (
          <button type="button" className={TOOL} title={tx("Seçimi kaldır")} aria-label={tx("{0} için seçimi kaldır", name)} onClick={reset}>
            <RotateCcw size={17} />
          </button>
        )}
      </span>
      {choosing && <ProductPicker device={device} close={() => setChoosing(false)} pick={choose} />}
    </>
  );
}
interface IdentityProps {
  device: Device;
  name: string;
  nameless: boolean;
  picked: boolean;
  hasPhoto: boolean;
}
const ASK = "mr-1 font-semibold text-amber";
/** Kimliği kesin olmayan cihazda "Bu hangisi?" sorusu, kesin olanda küçük "Yanlış mı tanındı?" bağlantısı. */
function Identity({ device, name, nameless, picked, hasPhoto }: IdentityProps) {
  /** Açık pencere; içinde önceden seçilecek marka. */
  const [which, setWhich] = useState<{ brandId?: string } | null>(null);
  const { maybe, brandId } = device;
  const unsure = !picked && (!!device.doubt || nameless);
  const open = maybe || nameless || !hasPhoto;
  return (
    <div className="flex flex-wrap items-center gap-2.5 border-t border-line px-5 py-3">
      {!unsure && (
        <button type="button" className="cursor-pointer text-[13px] text-dim underline underline-offset-4 hover:text-legend" onClick={() => setWhich({})}>
          {tx("Yanlış mı tanındı?")}
        </button>
      )}
      {unsure && open && (
        <>
          <span className={ASK}>{tx("Bu hangisi?")}</span>
          {maybe?.slice(0, 3).map((id) => {
            const brand = brandById(id);
            return (
              <button key={id} type="button" className="cap" onClick={() => setWhich({ brandId: id })}>
                {brand ? shownBrand(brand) : id}
              </button>
            );
          })}
          <button type="button" className="cap" onClick={() => setWhich(brandId ? { brandId } : {})}>
            {maybe ? tx("Başka") : tx("Seç")}
          </button>
        </>
      )}
      {unsure && !open && (
        <>
          <span className={ASK}>{tx("Bu {0} mi?", name)}</span>
          <button type="button" className="cap" onClick={() => answer(device, name, brandId)}>
            {tx("Evet")}
          </button>
          <button type="button" className="cap" onClick={() => setWhich({})}>
            {tx("Değil")}
          </button>
        </>
      )}
      {which && <WhichOne device={device} shown={name} {...which} close={() => setWhich(null)} />}
    </div>
  );
}
