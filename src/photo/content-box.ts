export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const CLEAR = 12;
const WHITE = 246;
/** Kenardaki boşluğu (saydam veya beyaz) bulur; ürün kartta büyük görünsün diye kırpılır. cut: arka plan zaten silinmiş, beyaz üründür. */
export function contentBox(px: Uint8ClampedArray, w: number, h: number, cut = false): Box | null {
  let left = w;
  let top = h;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (px[i + 3]! < CLEAR || (!cut && px[i]! > WHITE && px[i + 1]! > WHITE && px[i + 2]! > WHITE)) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return right < 0 ? null : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}
