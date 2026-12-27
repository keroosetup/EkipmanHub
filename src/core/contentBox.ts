/** Kenardaki boşluğu (saydam veya beyaz) bulur; ürün kartta büyük görünsün diye kırpılır. */
export function contentBox(px: Uint8ClampedArray, w: number, h: number, cut = false): { x: number; y: number; w: number; h: number } | null {
  const empty = (i: number) => px[i + 3]! < 12 || (!cut && px[i]! > 246 && px[i + 1]! > 246 && px[i + 2]! > 246);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!empty((y * w + x) * 4)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
