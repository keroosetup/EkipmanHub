import { useEffect, useRef, useState, type ReactNode } from "react";
import { loadPhoto, onBetterPhoto, readyPhoto } from "../../photo/photos";
import type { Product } from "../../shared/products";

interface Props {
  product: Product;
  width: 360 | 1400;
  className: string;
  /** Fotoğraf gelene kadar görünen. */
  fallback: ReactNode;
  /** Temiz fotoğrafı olmayan üründe gösterilir. */
  none?: ReactNode;
}
/** Mağaza fotoğrafı, arka planı silinmiş olarak. Ekrana yaklaşınca yüklenir. */
export function ShopImage({ product: given, width, className, fallback, none }: Props) {
  const box = useRef<HTMLSpanElement>(null);
  // Ürün nesnesi her listede yeniden kurulabilir; fotoğrafı belirleyen yalnızca adresidir.
  const [product, setProduct] = useState(given);
  const [src, setSrc] = useState<string | null | undefined>(() => readyPhoto(given, width));
  if (product.image !== given.image) {
    setProduct(given);
    setSrc(readyPhoto(given, width));
  }
  useEffect(() => {
    let live = true;
    let missing = false;
    const show = (data: string | null | undefined): void => {
      if (!live) return;
      missing = !data;
      setSrc(data);
    };
    const load = (): void => void loadPhoto(product, width).then(show);
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        near.disconnect();
        load();
      },
      { rootMargin: "500px" },
    );
    if (box.current) near.observe(box.current);
    const off = onBetterPhoto(product, width, () => show(readyPhoto(product, width)));
    // İnternet yokken inemeyen fotoğraf, bağlantı gelince yeniden denenir.
    const retry = (): void => {
      if (missing) load();
    };
    window.addEventListener("online", retry);
    return () => {
      live = false;
      window.removeEventListener("online", retry);
      near.disconnect();
      off();
    };
  }, [product, width]);
  return (
    <span ref={box} className="block h-full w-full">
      {src ? <img src={src} decoding="sync" alt={product.title} className={className} onError={() => setSrc(null)} /> : src === null ? (none ?? fallback) : fallback}
    </span>
  );
}
