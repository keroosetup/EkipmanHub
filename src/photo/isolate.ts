import { blur } from "./blur";

/*
 * Ürünü fotoğraftan ayırmanın ortak adımları. Düz zeminde cutout.ts yeter; sahneli fotoğrafta U²-Net (küçük) modelinin
 * 320×320 maskesi buraya gelir, fotoğrafın kendi kenarlarına oturtulur ve ürün dışındaki her parça atılır.
 */
export const NET = 320;
/** Ayrıntılı model (ISNet, Apache-2.0): uygulamayla gelmez, ilk zor fotoğrafta iner. */
export const FINE = 1024;
const SOLID = 128;

/** Fotoğrafı ayrıntılı modelin istediği düzene çevirir (px: 1024×1024 RGBA). */
export function toFine(px: Uint8ClampedArray): Float32Array {
  const n = FINE * FINE;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = px[i * 4 + c]! / 255 - 0.5;
  return out;
}
/** Fotoğrafı hızlı modelin istediği düzene çevirir (px: 320×320 RGBA). */
export function toInput(px: Uint8ClampedArray): Float32Array {
  const n = NET * NET;
  const out = new Float32Array(n * 3);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  let top = 1;
  for (let i = 0; i < n * 4; i++) if (i % 4 < 3 && px[i]! > top) top = px[i]!;
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = (px[i * 4 + c]! / top - mean[c]!) / std[c]!;
  return out;
}

function extent(mask: Float32Array): { low: number; scale: number } {
  let low = Infinity;
  let high = -Infinity;
  for (const v of mask) {
    if (v < low) low = v;
    if (v > high) high = v;
  }
  return { low, scale: 1 / Math.max(1e-6, high - low) };
}
/** Modelin küçük maskesini fotoğrafın boyutuna yumuşak geçişle büyütür. */
function enlarge(mask: Float32Array, w: number, h: number, net: number): Float32Array {
  const { low, scale } = extent(mask);
  const out = new Float32Array(w * h);
  const place = (n: number, size: number): number => Math.min(net - 1.001, Math.max(0, ((n + 0.5) * net) / size - 0.5));
  for (let y = 0; y < h; y++) {
    const fy = place(y, h);
    const y0 = fy | 0;
    const dy = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = place(x, w);
      const x0 = fx | 0;
      const dx = fx - x0;
      const at = y0 * net + x0;
      const upper = mask[at]! * (1 - dx) + mask[at + 1]! * dx;
      const lower = mask[at + net]! * (1 - dx) + mask[at + net + 1]! * dx;
      out[y * w + x] = (upper * (1 - dy) + lower * dy - low) * scale;
    }
  }
  return out;
}
/** Kaba maskeyi fotoğrafın renk kenarlarına oturtur (renkli yönlendirilmiş süzgeç, üç kanalın ortalaması). */
export function fitMask(mask: Float32Array, px: Uint8ClampedArray, w: number, h: number, net = NET): Float32Array {
  const n = w * h;
  const p = enlarge(mask, w, h, net);
  const r = Math.max(2, Math.round((Math.max(w, h) / net) * 2.5));
  const meanP = blur(p, w, h, r);
  const out = new Float32Array(n);
  const weight = new Float32Array(n);
  for (let c = 0; c < 3; c++) {
    const light = new Float32Array(n);
    const square = new Float32Array(n);
    const product = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const v = px[i * 4 + c]! / 255;
      light[i] = v;
      square[i] = v * v;
      product[i] = v * p[i]!;
    }
    const meanLight = blur(light, w, h, r);
    const meanSquare = blur(square, w, h, r);
    const meanProduct = blur(product, w, h, r);
    const slope = new Float32Array(n);
    const offset = new Float32Array(n);
    const trust = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const variance = meanSquare[i]! - meanLight[i]! * meanLight[i]!;
      const covariance = meanProduct[i]! - meanLight[i]! * meanP[i]!;
      slope[i] = covariance / (variance + 4e-4);
      offset[i] = meanP[i]! - slope[i]! * meanLight[i]!;
      trust[i] = Math.abs(covariance) + 1e-5;
    }
    // Kenarı en iyi hangi renk kanalı gösteriyorsa onun sözü geçer.
    const a = blur(slope, w, h, r);
    const b = blur(offset, w, h, r);
    const q = blur(trust, w, h, r);
    for (let i = 0; i < n; i++) {
      out[i] = out[i]! + (a[i]! * light[i]! + b[i]!) * q[i]!;
      weight[i] = weight[i]! + q[i]!;
    }
  }
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, Math.max(0, (out[i]! / weight[i]! - 0.3) / 0.4));
    out[i] = t * t * (3 - 2 * t);
  }
  return out;
}

/** Modelin kararsız kaldığı alanın ürüne oranı. 35 zor fotoğrafta 0,045'in altı neredeyse hep temizdi; üstünde eksik köşe, kalan zemin ve bozuk kesim başlıyor. */
const UNSURE = 0.045;
/** Bunun altında ayrıntılı modelin tek başına sözü geçer (aynı 35 fotoğrafta neredeyse hep kusursuzdu). */
const SURE = 0.03;
export function unsure(mask: Float32Array): number {
  const { low, scale } = extent(mask);
  let sum = 0;
  let area = 0;
  for (const v of mask) {
    const a = (v - low) * scale;
    sum += Math.min(a, 1 - a);
    if (a > 0.5) area++;
  }
  return sum / Math.max(1, area);
}
function overlap(a: Float32Array, b: Float32Array): number {
  let both = 0;
  let either = 0;
  for (let p = 0; p < a.length; p++) {
    const x = a[p]! > 0.5;
    const y = b[p]! > 0.5;
    if (x && y) both++;
    if (x || y) either++;
  }
  return both / Math.max(1, either);
}
export interface Guess {
  a: Float32Array;
  doubt: number;
}
/** İki modelin maskesinden hangisinin kullanılacağı; ikisi de kararsız ve birbirinden farklıysa null. */
export function settle(quick: Guess, fine: Guess | null): Float32Array | null {
  if (fine && fine.doubt < SURE) return fine.a;
  if (fine && fine.doubt < 0.1 && overlap(quick.a, fine.a) > 0.9) return quick.doubt < fine.doubt ? quick.a.map((v, p) => Math.max(v, fine.a[p]!)) : fine.a;
  return quick.doubt <= UNSURE ? quick.a : null;
}

export interface Shape {
  /** Kalan parça sayısı. */
  parts: number;
  /** Fotoğraftaki payı. */
  area: number;
  /** Ürünün fotoğraf kenarına değen payı: yarım çekilmiş üründe yüksektir. */
  touch: number;
  /** Dış çerçevesini ne kadar doldurduğu. */
  solid: number;
  /** Eni boyunun kaç katı. */
  wide: number;
}
/** Dört komşu: sol, sağ, üst, alt. */
function eachNear(p: number, w: number, n: number, visit: (m: number) => void): void {
  const x = p % w;
  if (x > 0) visit(p - 1);
  if (x < w - 1) visit(p + 1);
  if (p >= w) visit(p - w);
  if (p < n - w) visit(p + w);
}
/** Birbirine bağlı dolu parçalar: her noktanın parça numarası (0: boş) ve parçaların büyüklükleri. */
function findParts(px: Uint8ClampedArray, w: number, n: number): { label: Int32Array; sizes: number[] } {
  const label = new Int32Array(n);
  const stack = new Int32Array(n);
  const sizes: number[] = [];
  for (let start = 0; start < n; start++) {
    if (label[start] || px[start * 4 + 3]! < SOLID) continue;
    const id = sizes.length + 1;
    let count = 0;
    stack[count++] = start;
    label[start] = id;
    for (let at = 0; at < count; at++) {
      eachNear(stack[at]!, w, n, (m) => {
        if (label[m] || px[m * 4 + 3]! < SOLID) return;
        label[m] = id;
        stack[count++] = m;
      });
    }
    sizes.push(count);
  }
  return { label, sizes };
}
/** Ürünün içindeki yarı saydam yerleri doldurur: dışarıdan ulaşılamayan her nokta üründür. */
function fillInside(px: Uint8ClampedArray, w: number, h: number): void {
  const n = w * h;
  const outside = new Uint8Array(n);
  const stack = new Int32Array(n);
  let count = 0;
  const push = (p: number): void => {
    if (outside[p] || px[p * 4 + 3]! >= SOLID) return;
    outside[p] = 1;
    stack[count++] = p;
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  for (let at = 0; at < count; at++) eachNear(stack[at]!, w, n, push);
  // Kenarın iki noktalık yumuşak geçişi olduğu gibi kalır.
  const rim = new Uint8Array(n);
  for (let at = 0; at < count; at++) {
    eachNear(stack[at]!, w, n, (m) => {
      if (outside[m]) return;
      rim[m] = 1;
      eachNear(m, w, n, (k) => {
        if (!outside[k]) rim[k] = 1;
      });
    });
  }
  for (let p = 0; p < n; p++) if (!outside[p] && !rim[p]) px[p * 4 + 3] = 255;
}
/**
 * Alfa kanalında yalnızca ürünü bırakır: en büyük parça ve ona yakın büyüklüktekiler (kulaklığın iki teki gibi) kalır;
 * alıcı, yazı, rozet, tuş kapağı ve gölge silinir. fill: ürünün içindeki yarı saydam yerleri doldurur (yalnızca model maskesinde).
 */
export function onlyProduct(px: Uint8ClampedArray, w: number, h: number, share: number, fill = false): Shape {
  const n = w * h;
  const { label, sizes } = findParts(px, w, n);
  const largest = sizes.reduce((a, b) => Math.max(a, b), 0);
  const keep = new Set(sizes.flatMap((size, i) => (size >= largest * share ? [i + 1] : [])));

  // Kenar yumuşatması kalsın diye ürüne 2 nokta yakın yarı saydam yerler korunur; gölge ve kalıntılar gider.
  const away = new Uint8Array(n).fill(9);
  const queue = new Int32Array(n);
  let count = 0;
  let area = 0;
  let edge = 0;
  let left = w;
  let top = h;
  let right = 0;
  let bottom = 0;
  for (let p = 0; p < n; p++) {
    if (!keep.has(label[p]!)) continue;
    away[p] = 0;
    queue[count++] = p;
    area++;
    const x = p % w;
    const y = (p - x) / w;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
    if (!x || !y || x === w - 1 || y === h - 1) edge++;
  }
  for (let at = 0; at < count; at++) {
    const p = queue[at]!;
    const next = away[p]! + 1;
    if (next > 2) continue;
    eachNear(p, w, n, (m) => {
      if (away[m]! <= next) return;
      away[m] = next;
      queue[count++] = m;
    });
  }
  for (let p = 0; p < n; p++) if (away[p]! > 2) px[p * 4 + 3] = 0;
  if (fill) fillInside(px, w, h);
  const width = right - left + 1;
  const height = bottom - top + 1;
  return { parts: keep.size, area: area / n, touch: edge / (2 * (w + h)), solid: area ? area / (width * height) : 0, wide: area ? width / height : 1 };
}

/**
 * Fotoğraf adaylarını karşılaştırır: tek, bütün ve makul büyüklükteki ürün öne geçer. Düz zeminde kadrajı dolduran klavye yarım sayılmaz.
 * Kareye yakın dopdolu dikdörtgen ürün değil, içine yazı ve sahne basılmış tanıtım panosudur.
 */
export function score(s: Shape, clean: boolean): number {
  const fullFrame = clean && s.solid > 0.88 && s.wide > 1.9;
  // Düz sanılan zemin kenarda kaldıysa zemin düz değildir: ayırma yarım kalmıştır.
  const ragged = clean && !fullFrame && s.touch > 0.08;
  const ground = clean ? (ragged ? -0.4 : 0.6) : 0;
  const cropped = fullFrame ? 0 : Math.min(1, s.touch * 8);
  const badSize = s.area < 0.05 || s.area > 0.92 ? 1 : 0;
  const banner = s.solid > 0.9 && s.wide < 1.8 ? 1.2 : 0;
  return ground - (s.parts - 1) * 0.25 - cropped + Math.min(0.5, s.solid * 0.6) - badSize - banner;
}
/** En iyi aday; mağazanın sıralaması eşitlikte belirler. Hiçbiri `min` puana ulaşmazsa null. */
export function choose<T extends { shape: Shape | null; clean: boolean }>(list: readonly T[], min: number): T | null {
  let best: T | null = null;
  let top = min;
  for (const [i, s] of list.entries()) {
    if (!s.shape?.area) continue;
    const value = score(s.shape, s.clean) - i * 0.04;
    if (value >= top && (!best || value > top)) {
      top = value;
      best = s;
    }
  }
  return best;
}
