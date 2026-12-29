import { blur } from "./blur";

/* Kesilmiş ürünün kenarını düzelten son adımlar. */

/** Sekiz komşu: önce sol, sağ, üst, alt, sonra köşeler. Kenardan taşan -1 olur. */
function eight(p: number, w: number, n: number): readonly number[] {
  const x = p % w;
  const left = x > 0;
  const right = x < w - 1;
  const up = p >= w;
  const down = p + w < n;
  return [
    left ? p - 1 : -1,
    right ? p + 1 : -1,
    up ? p - w : -1,
    down ? p + w : -1,
    up && left ? p - w - 1 : -1,
    up && right ? p - w + 1 : -1,
    down && left ? p + w - 1 : -1,
    down && right ? p + w + 1 : -1,
  ];
}
/** Ürünün sınırındaki soluk (zemin beyazına yakın) noktaların payı: yüksekse ya ürün beyazdır ya da kenarda zemin kalmıştır. */
export function paleRim(px: Uint8ClampedArray, w: number, h: number): number {
  let rim = 0;
  let pale = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const i = p * 4;
      if (px[i + 3]! < 200) continue;
      if (px[i - 1]! > 60 && px[i + 7]! > 60 && px[(p - w) * 4 + 3]! > 60 && px[(p + w) * 4 + 3]! > 60) continue;
      rim++;
      if (Math.min(px[i]!, px[i + 1]!, px[i + 2]!) > 185) pale++;
    }
  }
  return rim ? pale / rim : 0;
}
/** Modelin "ürün değil" dediği soluk noktaları siler (kalan zemin ve gölge). Koyu ya da renkli yerlere dokunmaz; çok şey silinecekse vazgeçer. */
export function dropPale(px: Uint8ClampedArray, mask: Float32Array, raw: Uint8ClampedArray): boolean {
  const gone: number[] = [];
  let all = 0;
  for (let p = 0; p < mask.length; p++) {
    const i = p * 4;
    if (px[i + 3]! < 12) continue;
    all++;
    const low = Math.min(px[i]!, px[i + 1]!, px[i + 2]!);
    const spread = Math.max(px[i]!, px[i + 1]!, px[i + 2]!) - low;
    const ground = mask[p]! < 0.35 && low > 175 && spread < 26;
    const shadow = mask[p]! < 0.12 && low > 80 && spread < 14;
    if (ground || shadow) gone.push(p);
  }
  if (gone.length > all * 0.4) return false;
  for (const p of gone) px[p * 4 + 3] = 0;
  // Zeminle aynı beyazlıktaki üründen yanlışlıkla silinen yerler geri gelir.
  let back = 0;
  for (let p = 0; p < mask.length; p++) {
    const i = p * 4;
    if (mask[p]! <= 0.9 || px[i + 3]! >= 230 || raw[i + 3]! <= 230) continue;
    for (let c = 0; c < 4; c++) px[i + c] = raw[i + c]!;
    back++;
  }
  return gone.length + back > all * 0.002;
}
/** Kenardaki yarı saydam noktalara eski zeminin rengi bulaşmıştır; ürünün içindeki en yakın dolu rengi alırlar. */
export function cleanRim(px: Uint8ClampedArray, w: number, h: number): void {
  const n = w * h;
  const ready = new Uint8Array(n);
  let todo: number[] = [];
  for (let p = 0; p < n; p++) {
    const alpha = px[p * 4 + 3]!;
    if (alpha >= 250) ready[p] = 1;
    else if (alpha > 0) todo.push(p);
  }
  for (let pass = 0; pass < 6 && todo.length; pass++) {
    const later: number[] = [];
    const done: number[] = [];
    for (const p of todo) {
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      for (const m of eight(p, w, n)) {
        if (m < 0 || !ready[m]) continue;
        r += px[m * 4]!;
        g += px[m * 4 + 1]!;
        b += px[m * 4 + 2]!;
        count++;
      }
      if (!count) {
        later.push(p);
        continue;
      }
      px[p * 4] = r / count;
      px[p * 4 + 1] = g / count;
      px[p * 4 + 2] = b / count;
      done.push(p);
    }
    for (const p of done) ready[p] = 1;
    todo = later;
  }
}

/** Her noktaya, satır ya da sütun boyunca r uzağındaki en küçük (en büyük) değeri verir. */
function sweep(source: Uint8Array, w: number, h: number, r: number, across: boolean, smallest: boolean): Uint8Array {
  const out = new Uint8Array(w * h);
  const stop = smallest ? 0 : 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let value = 1 - stop;
      for (let k = -r; k <= r; k++) {
        const nx = across ? x + k : x;
        const ny = across ? y : y + k;
        const inside = nx >= 0 && nx < w && ny >= 0 && ny < h;
        if ((inside ? source[ny * w + nx]! : 0) === stop) {
          value = stop;
          break;
        }
      }
      out[y * w + x] = value;
    }
  }
  return out;
}
const THIN = 1;
const SEEN = 2;
/**
 * Düz zeminden kesilen kulaklığın kenarında kalan soluk dikenleri siler. Beyaz kablo da soluk ve incedir:
 * bu yüzden yalnızca birkaç noktalık, bir yere bağlanmayan parçalar gider, uzayıp giden kabloya dokunulmaz.
 */
export function dropSpecks(px: Uint8ClampedArray, w: number, h: number): void {
  const n = w * h;
  const R = 2;
  const most = Math.max(12, Math.round(n * 0.00008));
  const on = new Uint8Array(n);
  for (let p = 0; p < n; p++) on[p] = px[p * 4 + 3]! >= 128 ? 1 : 0;
  // Yarıçapı R olan kare hiçbir yerine sığmayan noktalar "ince"dir.
  const shrunk = sweep(sweep(on, w, h, R, true, true), w, h, R, false, true);
  const body = sweep(sweep(shrunk, w, h, R, true, false), w, h, R, false, false);
  const thin = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (!on[p] || body[p]) continue;
    const [r, g, b] = [px[p * 4]!, px[p * 4 + 1]!, px[p * 4 + 2]!];
    const low = Math.min(r, g, b);
    if (low > 170 && Math.max(r, g, b) - low < 60) thin[p] = THIN;
  }
  for (let start = 0; start < n; start++) {
    if (thin[start] !== THIN) continue;
    const part = [start];
    thin[start] = SEEN;
    for (let at = 0; at < part.length; at++) {
      for (const m of eight(part[at]!, w, n)) {
        if (m < 0 || thin[m] !== THIN) continue;
        thin[m] = SEEN;
        part.push(m);
      }
    }
    if (part.length <= most) for (const p of part) px[p * 4 + 3] = 0;
  }
}

/** Dört komşunun ve noktanın kendisinin en küçüğü ya da en büyüğü, `times` kez. */
function spread(source: Float32Array, w: number, h: number, times: number, pick: (a: number, b: number) => number): Float32Array {
  let now = source;
  for (let k = 0; k < times; k++) {
    const next = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        let v = now[p]!;
        if (x) v = pick(v, now[p - 1]!);
        if (x < w - 1) v = pick(v, now[p + 1]!);
        if (y) v = pick(v, now[p - w]!);
        if (y < h - 1) v = pick(v, now[p + w]!);
        next[p] = v;
      }
    }
    now = next;
  }
  return now;
}
/** Sınır şeridi ürünün rengini içeriden alır: zeminden bulaşan açık ton kaybolur. */
function colorFromInside(px: Uint8ClampedArray, w: number, n: number, deep: Float32Array, passes: number): void {
  const ready = new Uint8Array(n);
  let todo: number[] = [];
  for (let p = 0; p < n; p++) {
    if (deep[p] === 1) ready[p] = 1;
    else if (px[p * 4 + 3]) todo.push(p);
  }
  for (let pass = 0; pass < passes && todo.length; pass++) {
    const later: number[] = [];
    const done: (readonly [p: number, r: number, g: number, b: number])[] = [];
    for (const p of todo) {
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      const near = eight(p, w, n);
      for (let k = 0; k < 4; k++) {
        const m = near[k]!;
        if (m < 0 || !ready[m]) continue;
        r += px[m * 4]!;
        g += px[m * 4 + 1]!;
        b += px[m * 4 + 2]!;
        count++;
      }
      if (count) done.push([p, r / count, g / count, b / count]);
      else later.push(p);
    }
    // Şeridin iç yarısında kendi rengi ağır basar, dış yarısında içerinin rengi.
    const share = pass === 0 ? 0.35 : 0.85;
    for (const [p, r, g, b] of done) {
      const i = p * 4;
      px[i] = px[i]! * (1 - share) + r * share;
      px[i + 1] = px[i + 1]! * (1 - share) + g * share;
      px[i + 2] = px[i + 2]! * (1 - share) + b * share;
      ready[p] = 1;
    }
    todo = later;
  }
}
/**
 * Son kenar düzeltmesi: tek noktalık çıkıntıları siler, testere dişi gibi kalan kenarı yumuşatır ve sınırdaki noktalara
 * ürünün içindeki rengi verir. Üründen içerideki hiçbir şeye dokunmaz.
 */
export function smoothEdge(px: Uint8ClampedArray, w: number, h: number): void {
  const n = w * h;
  const r = Math.max(1, Math.round(Math.max(w, h) / 900));
  const hard = new Float32Array(n);
  for (let p = 0; p < n; p++) hard[p] = px[p * 4 + 3]! >= 128 ? 1 : 0;
  // r noktadan ince kırıntılar gider, ince kablo kalır (kablo en az 3-4 nokta kalındır).
  const open = spread(spread(hard, w, h, r, Math.min), w, h, r, Math.max);
  for (let p = 0; p < n; p++) open[p] = Math.min(open[p]!, hard[p]!);
  const soft = blur(blur(open, w, h, r), w, h, r);
  const deep = spread(spread(open, w, h, r, Math.min), w, h, r, Math.min);
  const wide = spread(open, w, h, r, Math.max);
  for (let p = 0; p < n; p++) {
    if (deep[p]) continue;
    const x = p % w;
    const y = (p - x) / w;
    // Fotoğrafın kenarına değen ürün yumuşatılmaz, orada kesik zaten düzdür.
    if (hard[p] && (x < 2 || y < 2 || x > w - 3 || y > h - 3)) continue;
    px[p * 4 + 3] = wide[p] ? Math.round(255 * Math.min(1, Math.max(0, (soft[p]! - 0.42) / 0.36))) : 0;
  }
  colorFromInside(px, w, n, deep, 4 * r + 2);
}
