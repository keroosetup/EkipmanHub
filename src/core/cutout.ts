/**
 * Düz beyaz veya açık gri arka planı saydam yapar. Kenardan içeri doğru yayılır, bu yüzden ürünün
 * içindeki beyazlar (beyaz tuşlar gibi) silinmez. Emin olunamazsa resme dokunmaz ve false döner.
 */
export function cutBackground(px: Uint8ClampedArray, w: number, h: number, holes = false): boolean {
  if (w < 8 || h < 8) return false;
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  let clear = 0; const sum = [0, 0, 0], light: number[] = [];
  for (const p of edge) { const i = p * 4; if (px[i + 3]! < 200) { clear++; continue; } if (Math.min(px[i]!, px[i + 1]!, px[i + 2]!) > 160) { light.push(p); sum[0]! += px[i]!; sum[1]! += px[i + 1]!; sum[2]! += px[i + 2]!; } }
  if (clear > edge.length * 0.3 || light.length < edge.length * 0.6) return false;
  const bg = sum.map((s) => s / light.length);
  const far = (p: number) => { const i = p * 4; return Math.max(Math.abs(px[i]! - bg[0]!), Math.abs(px[i + 1]! - bg[1]!), Math.abs(px[i + 2]! - bg[2]!)); };
  // Pay, arka planın kendi gürültüsüne göre seçilir: tertemiz beyaz zeminde dar tutulur ki beyaz ürünün kendisi silinmesin.
  const noise = light.map(far).sort((a, b) => a - b)[Math.floor(light.length * 0.98)]!, HARD = Math.min(14, Math.max(3, Math.ceil(noise * 1.5) + 2));
  const seen = new Uint8Array(w * h), queue = new Int32Array(w * h); let head = 0, tail = 0;
  for (const p of light) if (!seen[p] && far(p) <= HARD) { seen[p] = 1; queue[tail++] = p; }
  const rim: number[] = [];
  while (head < tail) {
    const p = queue[head++]!, x = p % w;
    for (const n of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) { if (n < 0 || n >= w * h || seen[n]) continue; if (far(n) <= HARD) { seen[n] = 1; queue[tail++] = n; } else { seen[n] = 2; rim.push(n); } }
  }
  // Kulaklıkta bandın ve kablonun içinde kapalı kalan zemin: arka planla aynı renkte, düz ve yeterince büyük bölge.
  if (holes) {
    const tried = new Uint8Array(w * h);
    for (let s = 0; s < w * h; s++) {
      if (seen[s] === 1 || tried[s] || far(s) > HARD) continue;
      const part: number[] = [s]; let flat = 0; tried[s] = 1;
      for (let at = 0; at < part.length; at++) { const p = part[at]!, x = p % w; if (far(p) <= Math.max(1, noise)) flat++; for (const n of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (n >= 0 && n < w * h && !tried[n] && seen[n] !== 1 && far(n) <= HARD) { tried[n] = 1; part.push(n); } }
      if (part.length < w * h * 0.0015 || flat < part.length * 0.75) continue;
      for (const p of part) { seen[p] = 1; queue[tail++] = p; }
      for (const p of part) for (const n of [p - 1, p + 1, p - w, p + w]) if (n >= 0 && n < w * h && !seen[n]) { seen[n] = 2; rim.push(n); }
    }
  }
  // Sıkıştırma kırıntıları: ürüne bağlı olmayan küçük noktalar da arka plandır.
  const label = new Uint8Array(w * h), stack = new Int32Array(w * h), dust = Math.max(12, w * h * 0.0006);
  for (let s = 0; s < w * h; s++) {
    if (seen[s] === 1 || label[s]) continue;
    let n = 0, at = 0; stack[n++] = s; label[s] = 1;
    while (at < n) { const p = stack[at++]!, x = p % w; for (const m of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (m >= 0 && m < w * h && !label[m] && seen[m] !== 1) { label[m] = 1; stack[n++] = m; } }
    if (n < dust) for (let i = 0; i < n; i++) { seen[stack[i]!] = 1; queue[tail++] = stack[i]!; }
  }
  // Ürün neredeyse yok olduysa arka planla aynı renktedir: özgün resmi bırak.
  if (tail > w * h * 0.94 || tail < w * h * 0.05) return false;
  // Yumuşak gölge: arka plana bitişik, renksiz ve pürüzsüz geçişli bölge. Beyaz hale kalmasın diye gerçek (siyah, yarı saydam) gölgeye çevrilir.
  const lum = (p: number) => { const i = p * 4; return (px[i]! + px[i + 1]! + px[i + 2]!) / 3; }, grey = (p: number) => { const i = p * 4; return Math.max(px[i]!, px[i + 1]!, px[i + 2]!) - Math.min(px[i]!, px[i + 1]!, px[i + 2]!) <= 12; };
  const base = (bg[0]! + bg[1]! + bg[2]!) / 3;
  // Önce gevşek, ürüne taşarsa daha sıkı geçiş payıyla denenir. Çok büyüyen bölge gölge değil, beyaz/gri ürünün kendisidir.
  const reach = Math.max(20, Math.max(w, h) * 0.08);
  for (const step of [5, 3, 2, 1.2]) {
    const mark = new Uint8Array(w * h), soft: number[] = []; let at = 0, depth = 0, layer = 0;
    for (const p of rim) if (seen[p] !== 1 && grey(p) && base - lum(p) <= HARD + 6) { mark[p] = 1; soft.push(p); }
    layer = soft.length;
    while (at < soft.length) {
      if (at === layer) { layer = soft.length; if (++depth > reach) break; }
      const p = soft[at++]!, x = p % w, l = lum(p);
      for (const n of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (n >= 0 && n < w * h && !mark[n] && seen[n] !== 1 && px[n * 4 + 3]! > 200 && grey(n) && lum(n) > 110 && Math.abs(lum(n) - l) <= step) { mark[n] = 1; soft.push(n); }
    }
    // Gölge ürünün kenarında kendiliğinden biter; hâlâ ilerliyorsa ürüne taşmıştır.
    if (at < soft.length || soft.length > (w * h - tail) * 0.7) continue;
    for (const p of soft) { const i = p * 4, a = Math.max(0, 1 - lum(p) / base); seen[p] = 3; px[i] = px[i + 1] = px[i + 2] = 0; px[i + 3] = Math.round(a * 255); }
    break;
  }
  // Kenar: fotoğrafta ürünle beyazın karıştığı iki piksellik şerit. Beyaz payı çıkarılıp yerine içerideki ürün rengi, saydamlıkla konur; ince beyaz çizgi kalmaz.
  const src = new Uint8ClampedArray(px), out = (p: number) => seen[p] === 1 || seen[p] === 3, from = (p: number) => { const i = p * 4; return Math.max(Math.abs(src[i]! - bg[0]!), Math.abs(src[i + 1]! - bg[1]!), Math.abs(src[i + 2]! - bg[2]!)); };
  const near = (p: number) => { const x = p % w; return [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w].filter((n) => n >= 0 && n < w * h); };
  const first = new Set<number>(), second = new Set<number>();
  for (let i = 0; i < tail; i++) for (const n of near(queue[i]!)) if (!out(n)) first.add(n);
  for (const p of rim) if (seen[p] === 3) for (const n of near(p)) if (!out(n)) first.add(n);
  for (const p of first) for (const n of near(p)) if (!out(n) && !first.has(n)) second.add(n);
  for (const [band, reach] of [[first, 3], [second, 2]] as const) for (const p of band) {
    const x = p % w, y = (p - x) / w, d = from(p); let top = d, at = p;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const n = ny * w + nx, v = out(n) ? 0 : from(n); if (v > top) { top = v; at = n; } }
    // İkinci sırada yalnızca koyu/renkli üründeki belirgin beyazlık düzeltilir.
    if (band === second && (top < 60 || d > top * 0.75)) continue;
    const i = p * 4; for (let c = 0; c < 3; c++) px[i + c] = src[at * 4 + c]!;
    px[i + 3] = Math.round((d / Math.max(1, top)) * 255);
  }
  for (let i = 0; i < tail; i++) px[queue[i]! * 4 + 3] = 0;
  return true;
}
