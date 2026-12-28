/*
 * Ürünü fotoğraftan ayırmanın ortak adımları. Düz zeminde cutout.ts yeter; sahneli fotoğrafta U²-Net (küçük) modelinin
 * 320×320 maskesi buraya gelir, fotoğrafın kendi kenarlarına oturtulur ve ürün dışındaki her parça atılır.
 */
export const NET = 320;
/** Ayrıntılı model (ISNet, Apache-2.0): uygulamayla gelmez, ilk zor fotoğrafta iner. */
export const FINE = 1024;
export function toFine(px: Uint8ClampedArray): Float32Array { const n = FINE * FINE, out = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = px[i * 4 + c]! / 255 - 0.5; return out; }
/** Fotoğrafı modelin istediği düzene çevirir (px: 320×320 RGBA). */
export function toInput(px: Uint8ClampedArray): Float32Array {
  const n = NET * NET, out = new Float32Array(n * 3), mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225]; let top = 1;
  for (let i = 0; i < n * 4; i++) if (i % 4 < 3 && px[i]! > top) top = px[i]!;
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = (px[i * 4 + c]! / top - mean[c]!) / std[c]!;
  return out;
}
function blur(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = -r; x < w; x++) { if (x + r < w) { s += a[y * w + x + r]!; n++; } if (x - r - 1 >= 0) { s -= a[y * w + x - r - 1]!; n--; } if (x >= 0) t[y * w + x] = s / n; } }
  for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let y = -r; y < h; y++) { if (y + r < h) { s += t[(y + r) * w + x]!; n++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]!; n--; } if (y >= 0) o[y * w + x] = s / n; } }
  return o;
}
/** Kaba maskeyi fotoğrafın renk kenarlarına oturtur (renkli yönlendirilmiş süzgeç, üç kanalın ortalaması). */
export function fitMask(mask: Float32Array, px: Uint8ClampedArray, w: number, h: number, net = NET): Float32Array {
  let lo = Infinity, hi = -Infinity; for (const v of mask) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const p = new Float32Array(w * h), k = 1 / Math.max(1e-6, hi - lo);
  for (let y = 0; y < h; y++) { const fy = Math.min(net - 1.001, Math.max(0, ((y + 0.5) * net) / h - 0.5)), y0 = fy | 0, dy = fy - y0;
    for (let x = 0; x < w; x++) { const fx = Math.min(net - 1.001, Math.max(0, ((x + 0.5) * net) / w - 0.5)), x0 = fx | 0, dx = fx - x0, at = y0 * net + x0;
      p[y * w + x] = ((mask[at]! * (1 - dx) + mask[at + 1]! * dx) * (1 - dy) + (mask[at + net]! * (1 - dx) + mask[at + net + 1]! * dx) * dy - lo) * k; } }
  const r = Math.max(2, Math.round((Math.max(w, h) / net) * 2.5)), out = new Float32Array(w * h), mp = blur(p, w, h, r);
  let weight: Float32Array | null = null;
  for (let c = 0; c < 3; c++) {
    const I = new Float32Array(w * h), II = new Float32Array(w * h), Ip = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { const v = px[i * 4 + c]! / 255; I[i] = v; II[i] = v * v; Ip[i] = v * p[i]!; }
    const mI = blur(I, w, h, r), mII = blur(II, w, h, r), mIp = blur(Ip, w, h, r), a = new Float32Array(w * h), b = new Float32Array(w * h), q = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { const v = mII[i]! - mI[i]! * mI[i]!, cov = mIp[i]! - mI[i]! * mp[i]!; a[i] = cov / (v + 4e-4); b[i] = mp[i]! - a[i]! * mI[i]!; q[i] = Math.abs(cov) + 1e-5; }
    // Kenarı en iyi hangi renk kanalı gösteriyorsa onun sözü geçer.
    const A = blur(a, w, h, r), B = blur(b, w, h, r), Q = blur(q, w, h, r); weight ??= new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { out[i] = out[i]! + (A[i]! * I[i]! + B[i]!) * Q[i]!; weight[i] = weight[i]! + Q[i]!; }
  }
  for (let i = 0; i < w * h; i++) { const t = Math.min(1, Math.max(0, (out[i]! / weight![i]! - 0.3) / 0.4)); out[i] = t * t * (3 - 2 * t); }
  return out;
}
/** Modelin kararsız kaldığı alanın ürüne oranı. 35 zor fotoğrafta (27.12.2026) 0,045'in altı neredeyse hep temizdi; üstünde eksik köşe, kalan zemin ve bozuk kesim başlıyor. */
export const UNSURE = 0.045;
export function unsure(mask: Float32Array): number {
  let lo = Infinity, hi = -Infinity, sum = 0, area = 0; for (const v of mask) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const k = 1 / Math.max(1e-6, hi - lo); for (const v of mask) { const a = (v - lo) * k; sum += Math.min(a, 1 - a); if (a > 0.5) area++; } return sum / Math.max(1, area);
}
/** Bunun altında ayrıntılı modelin tek başına sözü geçer (35 zor fotoğraf, 28.12.2026: altındakiler neredeyse hep kusursuzdu). */
const SURE = 0.03;
const overlap = (a: Float32Array, b: Float32Array): number => { let i = 0, u = 0; for (let p = 0; p < a.length; p++) { const x = a[p]! > 0.5, y = b[p]! > 0.5; if (x && y) i++; if (x || y) u++; } return i / Math.max(1, u); };
export interface Guess { a: Float32Array; doubt: number }
/** İki modelin maskesinden hangisinin kullanılacağı; ikisi de kararsız ve birbirinden farklıysa null. */
export function settle(quick: Guess, fine: Guess | null): Float32Array | null {
  if (fine && fine.doubt < SURE) return fine.a;
  if (fine && fine.doubt < 0.1 && overlap(quick.a, fine.a) > 0.9) return quick.doubt < fine.doubt ? quick.a.map((v, p) => Math.max(v, fine.a[p]!)) : fine.a;
  return quick.doubt <= UNSURE ? quick.a : null;
}
export interface Shape { /** Kalan parça sayısı. */ parts: number; /** Fotoğraftaki payı. */ area: number; /** Ürünün fotoğraf kenarına değen payı: yarım çekilmiş üründe yüksektir. */ touch: number; /** Dış çerçevesini ne kadar doldurduğu. */ solid: number; /** Eni boyunun kaç katı. */ wide: number }
/**
 * Alfa kanalında yalnızca ürünü bırakır: en büyük parça ve ona yakın büyüklüktekiler (kulaklığın iki teki gibi) kalır;
 * alıcı, yazı, rozet, tuş kapağı ve gölge silinir. fill: ürünün içindeki yarı saydam yerleri doldurur (yalnızca model maskesinde).
 */
export function onlyProduct(px: Uint8ClampedArray, w: number, h: number, share: number, fill = false): Shape {
  const n = w * h, label = new Int32Array(n), stack = new Int32Array(n), parts: { id: number; size: number }[] = [];
  const near = (p: number, f: (m: number) => void) => { const x = p % w; if (x > 0) f(p - 1); if (x < w - 1) f(p + 1); if (p >= w) f(p - w); if (p < n - w) f(p + w); };
  for (let s = 0; s < n; s++) { if (label[s] || px[s * 4 + 3]! < 128) continue; const id = parts.length + 1; let len = 0; stack[len++] = s; label[s] = id; for (let at = 0; at < len; at++) near(stack[at]!, (m) => { if (!label[m] && px[m * 4 + 3]! >= 128) { label[m] = id; stack[len++] = m; } }); parts.push({ id, size: len }); }
  const top = Math.max(0, ...parts.map((p) => p.size)), keep = new Set(parts.filter((p) => p.size >= top * share).map((p) => p.id));
  // Kenar yumuşatması kalsın diye ürüne 2 piksel yakın yarı saydam noktalar korunur; gölge ve kalıntılar gider.
  const dist = new Uint8Array(n).fill(9); let len = 0, area = 0, edge = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let p = 0; p < n; p++) if (keep.has(label[p]!)) { dist[p] = 0; stack[len++] = p; area++; const x = p % w, y = (p - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (!x || !y || x === w - 1 || y === h - 1) edge++; }
  for (let at = 0; at < len; at++) { const p = stack[at]!; if (dist[p]! >= 2) continue; near(p, (m) => { if (dist[m]! > dist[p]! + 1) { dist[m] = dist[p]! + 1; stack[len++] = m; } }); }
  for (let p = 0; p < n; p++) if (dist[p]! > 2) px[p * 4 + 3] = 0;
  if (fill) {
    const out = new Uint8Array(n); len = 0; const push = (p: number) => { if (!out[p] && px[p * 4 + 3]! < 128) { out[p] = 1; stack[len++] = p; } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    for (let at = 0; at < len; at++) near(stack[at]!, push);
    const rim = new Uint8Array(n); for (let at = 0; at < len; at++) near(stack[at]!, (m) => { if (!out[m]) { rim[m] = 1; near(m, (k) => { if (!out[k]) rim[k] = 1; }); } });
    for (let p = 0; p < n; p++) if (!out[p] && !rim[p]) px[p * 4 + 3] = 255;
  }
  return { parts: keep.size, area: area / n, touch: edge / (2 * (w + h)), solid: area ? area / ((x1 - x0 + 1) * (y1 - y0 + 1)) : 0, wide: area ? (x1 - x0 + 1) / (y1 - y0 + 1) : 1 };
}
/**
 * Fotoğraf adaylarını karşılaştırır: tek, bütün ve makul büyüklükteki ürün öne geçer. Düz zeminde kadrajı dolduran klavye yarım sayılmaz.
 * Kareye yakın dopdolu dikdörtgen ürün değil, içine yazı ve sahne basılmış tanıtım panosudur.
 */
export function score(s: Shape, clean: boolean): number {
  // Düz sanılan zemin kenarda kaldıysa zemin düz değildir: ayırma yarım kalmıştır.
  const full = clean && s.solid > 0.88 && s.wide > 1.9, ragged = clean && !full && s.touch > 0.08;
  return (clean ? (ragged ? -0.4 : 0.6) : 0) - (s.parts - 1) * 0.25 - (full ? 0 : Math.min(1, s.touch * 8)) + Math.min(0.5, s.solid * 0.6) - (s.area < 0.05 || s.area > 0.92 ? 1 : 0) - (s.solid > 0.9 && s.wide < 1.8 ? 1.2 : 0);
}
/** Ürünün sınırındaki soluk (zemin beyazına yakın) noktaların payı: yüksekse ya ürün beyazdır ya da kenarda zemin kalmıştır. */
export function paleRim(px: Uint8ClampedArray, w: number, h: number): number {
  let rim = 0, pale = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const p = y * w + x, i = p * 4; if (px[i + 3]! < 200 || (px[i - 1]! > 60 && px[i + 7]! > 60 && px[(p - w) * 4 + 3]! > 60 && px[(p + w) * 4 + 3]! > 60)) continue; rim++; if (Math.min(px[i]!, px[i + 1]!, px[i + 2]!) > 185) pale++; }
  return rim ? pale / rim : 0;
}
/** Modelin "ürün değil" dediği soluk noktaları siler (kalan zemin ve gölge). Koyu ya da renkli yerlere dokunmaz; çok şey silinecekse vazgeçer. */
export function dropPale(px: Uint8ClampedArray, mask: Float32Array, raw: Uint8ClampedArray): boolean {
  const gone: number[] = []; let all = 0;
  for (let p = 0; p < mask.length; p++) { const i = p * 4; if (px[i + 3]! < 12) continue; all++; const lo = Math.min(px[i]!, px[i + 1]!, px[i + 2]!), hi = Math.max(px[i]!, px[i + 1]!, px[i + 2]!); if ((mask[p]! < 0.35 && lo > 175 && hi - lo < 26) || (mask[p]! < 0.12 && lo > 80 && hi - lo < 14)) gone.push(p); }
  if (gone.length > all * 0.4) return false; for (const p of gone) px[p * 4 + 3] = 0;
  // Zeminle aynı beyazlıktaki üründen yanlışlıkla silinen yerler geri gelir.
  let back = 0; for (let p = 0; p < mask.length; p++) if (mask[p]! > 0.9 && px[p * 4 + 3]! < 230 && raw[p * 4 + 3]! > 230) { for (let c = 0; c < 4; c++) px[p * 4 + c] = raw[p * 4 + c]!; back++; }
  return gone.length + back > all * 0.002;
}
/** En iyi aday; mağazanın sıralaması eşitlikte belirler. Hiçbiri min puana ulaşmazsa null. */
export function choose<T extends { shape: Shape | null; clean: boolean }>(list: readonly T[], min: number): T | null {
  let best: T | null = null, top = min; for (const [i, s] of list.entries()) { if (!s.shape || !s.shape.area) continue; const v = score(s.shape, s.clean) - i * 0.04; if (v >= top && (!best || v > top)) { top = v; best = s; } } return best;
}
/** Kenardaki yarı saydam noktalara eski zeminin rengi bulaşmıştır; ürünün içindeki en yakın dolu rengi alırlar. */
export function cleanRim(px: Uint8ClampedArray, w: number, h: number) {
  let todo: number[] = []; const ok = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) { const a = px[p * 4 + 3]!; if (a >= 250) ok[p] = 1; else if (a > 0) todo.push(p); }
  for (let pass = 0; pass < 6 && todo.length; pass++) { const next: number[] = [], done: number[] = [];
    for (const p of todo) { const x = p % w; let r = 0, g = 0, b = 0, n = 0; for (const m of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w, x > 0 ? p - w - 1 : -1, x < w - 1 ? p - w + 1 : -1, x > 0 ? p + w - 1 : -1, x < w - 1 ? p + w + 1 : -1]) if (m >= 0 && m < w * h && ok[m]) { r += px[m * 4]!; g += px[m * 4 + 1]!; b += px[m * 4 + 2]!; n++; }
      if (n) { px[p * 4] = r / n; px[p * 4 + 1] = g / n; px[p * 4 + 2] = b / n; done.push(p); } else next.push(p); }
    for (const p of done) ok[p] = 1; todo = next; }
}

/**
 * Düz zeminden kesilen kulaklığın kenarında kalan soluk dikenleri siler. Beyaz kablo da soluk ve incedir:
 * bu yüzden yalnızca birkaç noktalık, bir yere bağlanmayan parçalar gider, uzayıp giden kabloya dokunulmaz.
 */
export function dropSpecks(px: Uint8ClampedArray, w: number, h: number) {
  const n = w * h, on = new Uint8Array(n), R = 2, most = Math.max(12, Math.round(n * 0.00008)); for (let p = 0; p < n; p++) on[p] = px[p * 4 + 3]! >= 128 ? 1 : 0;
  // Açma: yarıçapı R olan kare hiçbir yerine sığmayan noktalar "ince"dir.
  const line = (src: Uint8Array, dx: number, dy: number, all: boolean) => { const o = new Uint8Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = all ? 1 : 0; for (let k = -R; k <= R; k++) { const X = x + dx * k, Y = y + dy * k, s = X >= 0 && X < w && Y >= 0 && Y < h ? src[Y * w + X]! : 0; if (all ? !s : s) { v = all ? 0 : 1; break; } } o[y * w + x] = v; } return o; };
  const body = line(line(line(line(on, 1, 0, true), 0, 1, true), 1, 0, false), 0, 1, false), thin = new Uint8Array(n);
  for (let p = 0; p < n; p++) if (on[p] && !body[p]) { const r = px[p * 4]!, g = px[p * 4 + 1]!, b = px[p * 4 + 2]!; if (Math.min(r, g, b) > 170 && Math.max(r, g, b) - Math.min(r, g, b) < 60) thin[p] = 1; }
  for (let p = 0; p < n; p++) if (thin[p] === 1) {
    const part = [p]; thin[p] = 2; for (let i = 0; i < part.length; i++) { const q = part[i]!, x = q % w; for (const m of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w, x ? q - w - 1 : -1, x < w - 1 ? q - w + 1 : -1, x ? q + w - 1 : -1, x < w - 1 ? q + w + 1 : -1]) if (m >= 0 && m < n && thin[m] === 1) { thin[m] = 2; part.push(m); } }
    if (part.length <= most) for (const q of part) px[q * 4 + 3] = 0;
  }
}

/**
 * Son kenar düzeltmesi: tek noktalık çıkıntıları siler, testere dişi gibi kalan kenarı yumuşatır ve sınırdaki noktalara
 * ürünün içindeki rengi verir. Üründen içerideki hiçbir şeye dokunmaz.
 */
export function smoothEdge(px: Uint8ClampedArray, w: number, h: number) {
  const n = w * h, r = Math.max(1, Math.round(Math.max(w, h) / 900)), hard = new Float32Array(n); for (let p = 0; p < n; p++) hard[p] = px[p * 4 + 3]! >= 128 ? 1 : 0;
  // Açma: r noktadan ince kırıntılar gider, ince kablo kalır (kablo en az 3-4 nokta kalındır).
  const near = (src: Float32Array, pick: (a: number, b: number) => number) => { let a = src; for (let k = 0; k < r; k++) { const o = new Float32Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; let v = a[p]!; if (x) v = pick(v, a[p - 1]!); if (x < w - 1) v = pick(v, a[p + 1]!); if (y) v = pick(v, a[p - w]!); if (y < h - 1) v = pick(v, a[p + w]!); o[p] = v; } a = o; } return a; };
  const open = near(near(hard, Math.min), Math.max); for (let p = 0; p < n; p++) open[p] = Math.min(open[p]!, hard[p]!);
  const soft = blur(blur(open, w, h, r), w, h, r), deep = near(near(open, Math.min), Math.min), wide = near(open, Math.max);
  for (let p = 0; p < n; p++) {
    if (deep[p]) continue; const i = p * 4;
    // Fotoğrafın kenarına değen ürün yumuşatılmaz, orada kesik zaten düzdür.
    const x = p % w, y = (p - x) / w; if (hard[p] && (x < 2 || y < 2 || x > w - 3 || y > h - 3)) continue;
    if (!wide[p]) { px[i + 3] = 0; continue; }
    px[i + 3] = Math.round(255 * Math.min(1, Math.max(0, (soft[p]! - 0.42) / 0.36)));
  }
  // Sınır şeridi ürünün rengini içeriden alır: zeminden bulaşan açık ton kaybolur.
  let todo: number[] = []; const ok = new Uint8Array(n); for (let p = 0; p < n; p++) { if (deep[p] === 1) ok[p] = 1; else if (px[p * 4 + 3]) todo.push(p); }
  for (let pass = 0; pass < 4 * r + 2 && todo.length; pass++) { const next: number[] = [], done: [number, number, number, number][] = [];
    for (const p of todo) { const x = p % w; let R = 0, G = 0, B = 0, c = 0; for (const m of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (m >= 0 && m < n && ok[m]) { R += px[m * 4]!; G += px[m * 4 + 1]!; B += px[m * 4 + 2]!; c++; } if (c) done.push([p, R / c, G / c, B / c]); else next.push(p); }
    // Şeridin iç yarısında kendi rengi ağır basar, dış yarısında içerinin rengi.
    for (const [p, R, G, B] of done) { const i = p * 4, k = pass === 0 ? 0.35 : 0.85; px[i] = px[i]! * (1 - k) + R * k; px[i + 1] = px[i + 1]! * (1 - k) + G * k; px[i + 2] = px[i + 2]! * (1 - k) + B * k; ok[p] = 1; } todo = next; }
}
