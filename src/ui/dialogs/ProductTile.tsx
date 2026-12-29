import type { ReactNode } from "react";
import { shortTitle, type Product } from "../../shared/products";
import { ShopImage } from "../parts/ShopImage";

export const GRID = "grid auto-rows-max grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-4";
interface Props {
  product?: Product | undefined;
  /** Verilmezse ürünün kısa adı. */
  name?: string;
  /** Fotoğraf yoksa yerine yazılan. */
  empty?: string;
  faded?: boolean;
  onPick(): void;
  children?: ReactNode;
}
/** Küçük fotoğraf ve altında adı: pencerelerdeki model listeleri bununla çizilir. */
export function ProductTile({ product, name, empty, faded, onPick, children }: Props) {
  return (
    <button type="button" className={`w-full cursor-pointer rounded-lg bg-tray p-3 text-left hover:bg-cap ${faded ? "opacity-60" : ""}`} onClick={onPick}>
      <span className="block h-28 overflow-hidden">
        {product ? <ShopImage product={product} width={360} className="h-full w-full object-contain" fallback={<span />} /> : <span className="grid h-full place-items-center text-dim">{empty}</span>}
      </span>
      <span className="mt-2 block">{name ?? (product && shortTitle(product))}</span>
      {children}
    </button>
  );
}
