import NAMES from "./data/headsets.json";
import { hex4 } from "./hex";

/** USB kulaklık kimlikleri: üretici numarası → ürün numarası → ad. Kaynak: HeadsetControl projesi. */
const TABLE = NAMES as Record<string, Record<string, string>>;
/** Üretici numarasından marka (yalnızca kulaklık ve ses markaları). */
const VENDORS: Record<string, string> = {
  "3329": "Audeze", "1377": "Sennheiser", "1395": "Sennheiser", "0b0e": "Jabra", "047f": "Plantronics", "041e": "Creative", "2972": "FiiO", "05fc": "JBL",
  "0909": "Audio-Technica", "05a7": "Bose", "054c": "Sony", "14ed": "Shure", "9886": "ASTRO", "35d8": "Moondrop", "3142": "FIFINE", "0cd4": "Bang & Olufsen",
};
export const headsetName = (vendorId: number, productId: number): string | null => TABLE[hex4(vendorId)]?.[hex4(productId)] ?? null;
export const headsetVendor = (vendorId: number): string | null => VENDORS[hex4(vendorId)] ?? null;
/** Listedeki bütün kulaklıklar (denetim için). */
export const headsetList = (): { vendorId: number; productId: number; name: string }[] =>
  Object.entries(TABLE).flatMap(([v, products]) => Object.entries(products).map(([p, name]) => ({ vendorId: parseInt(v, 16), productId: parseInt(p, 16), name })));
