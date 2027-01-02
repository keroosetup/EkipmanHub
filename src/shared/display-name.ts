import { brandIn, shortBrand } from "./brands";

type Brand = NonNullable<ReturnType<typeof brandIn>>;
/** Üretici alanına markasını değil çipini veya hiçbir şey söylemeyen bir sözcük yazan cihazlar. */
const NO_MAKER =
  /^(compx|sino ?wealth|sonix( technology.*)?|yichip|telink|beken|pixart( imaging.*)?|by ?tech|semico|holtek.*|areson|instant( microelectronics.*)?|evision|nordic( semiconductor.*)?|zephyr.*|cx.*|usb.*|hid.*|microsoft|generic.*|\(?standard.*|\(?standart.*|unknown|n\/?a|china.*|rdr|mosart.*|realtek.*|.{1,2})$/i;
/**
 * Görünen ad: "Marka Ürün" ve istenirse " [MI_01]". Üretici alanı marka değil de çip üreticisiyse yazılmaz:
 * "Compx VXE R1" yanlış marka gibi görünürdü.
 */
export function displayName(d: { manufacturer: string; product: string; brand?: Brand | undefined; interface?: number }): string {
  const product = d.product.trim();
  const maker = d.manufacturer.trim();
  const said = brandIn(product);
  const front = said ? "" : d.brand ? shortBrand(d.brand).replace(/ G$/, "") : NO_MAKER.test(maker) ? "" : maker;
  const has = !front || product.toLowerCase().includes(front.toLowerCase()) || !!d.brand?.match.test(product);
  return `${has ? "" : `${front} `}${product}${d.interface === undefined ? "" : ` [MI_${d.interface.toString(16).padStart(2, "0").toUpperCase()}]`}`.trim();
}
