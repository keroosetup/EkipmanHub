/**
 * Düz beyaz veya açık gri arka planı saydam yapar. Kenardan içeri doğru yayılır, bu yüzden ürünün
 * içindeki beyazlar (beyaz tuşlar gibi) silinmez. Emin olunamazsa resme dokunmaz ve false döner.
 */
export function cutBackground(px: Uint8ClampedArray, w: number, h: number, holes = false): boolean {
  if (w < 8 || h < 8) return false;
  const ground = findGround(px, w, h);
  if (!ground) return false;
  const cut = new Cutout(px, w, h, ground);
  cut.flood();
  if (holes) cut.openHoles();
  cut.sweepDust();
  if (!cut.plausible()) return false;
  cut.softenShadow();
  cut.featherEdge();
  cut.erase();
  return true;
}

interface Ground {
  color: readonly [number, number, number];
  /** Arka planın kendi gürültüsü. */
  noise: number;
  /** Bu kadar farklı olan nokta hâlâ arka plandır. */
  tolerance: number;
  /** Fotoğraf kenarındaki açık renkli noktalar: yayılma buradan başlar. */
  seeds: number[];
}
const OPAQUE = 200;
const LIGHT = 160;
const distance = (px: Uint8ClampedArray, p: number, [r, g, b]: Ground["color"]): number => {
  const i = p * 4;
  return Math.max(Math.abs(px[i]! - r), Math.abs(px[i + 1]! - g), Math.abs(px[i + 2]! - b));
};
function findGround(px: Uint8ClampedArray, w: number, h: number): Ground | null {
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  const seeds: number[] = [];
  let clear = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  for (const p of edge) {
    const i = p * 4;
    if (px[i + 3]! < OPAQUE) {
      clear++;
    } else if (Math.min(px[i]!, px[i + 1]!, px[i + 2]!) > LIGHT) {
      seeds.push(p);
      r += px[i]!;
      g += px[i + 1]!;
      b += px[i + 2]!;
    }
  }
  if (clear > edge.length * 0.3 || seeds.length < edge.length * 0.6) return null;
  const color = [r / seeds.length, g / seeds.length, b / seeds.length] as const;
  // Pay, arka planın kendi gürültüsüne göre seçilir: tertemiz beyaz zeminde dar tutulur ki beyaz ürünün kendisi silinmesin.
  const spread = seeds.map((p) => distance(px, p, color)).sort((x, y) => x - y);
  const noise = spread[Math.floor(seeds.length * 0.98)]!;
  return { color, noise, tolerance: Math.min(14, Math.max(3, Math.ceil(noise * 1.5) + 2)), seeds };
}

const enum Mark {
  Unseen = 0,
  Ground = 1,
  /** Arka plana değen ama arka plan olmayan nokta. */
  Rim = 2,
  Shadow = 3,
}
class Cutout {
  private readonly size: number;
  private readonly mark: Uint8Array;
  /** Silinecek noktalar. */
  private readonly gone: Int32Array;
  private count = 0;
  private readonly rim: number[] = [];

  constructor(
    private readonly px: Uint8ClampedArray,
    private readonly w: number,
    private readonly h: number,
    private readonly ground: Ground,
  ) {
    this.size = w * h;
    this.mark = new Uint8Array(this.size);
    this.gone = new Int32Array(this.size);
  }
  private far(p: number): number {
    return distance(this.px, p, this.ground.color);
  }
  private isGround(p: number): boolean {
    return this.far(p) <= this.ground.tolerance;
  }
  /** Komşular: sol, sağ, üst, alt. Kenardan taşan -1 olur. */
  private around(p: number): readonly number[] {
    const { w } = this;
    const x = p % w;
    return [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w < this.size ? p + w : -1];
  }
  private remove(p: number): void {
    this.mark[p] = Mark.Ground;
    this.gone[this.count++] = p;
  }

  flood(): void {
    for (const p of this.ground.seeds) if (!this.mark[p] && this.isGround(p)) this.remove(p);
    for (let head = 0; head < this.count; head++) {
      for (const n of this.around(this.gone[head]!)) {
        if (n < 0 || this.mark[n]) continue;
        if (this.isGround(n)) {
          this.remove(n);
        } else {
          this.mark[n] = Mark.Rim;
          this.rim.push(n);
        }
      }
    }
  }
  /** Kulaklıkta bandın ve kablonun içinde kapalı kalan zemin: arka planla aynı renkte, düz ve yeterince büyük bölge. */
  openHoles(): void {
    const tried = new Uint8Array(this.size);
    const calm = Math.max(1, this.ground.noise);
    for (let start = 0; start < this.size; start++) {
      if (this.mark[start] === Mark.Ground || tried[start] || !this.isGround(start)) continue;
      const part = [start];
      let flat = 0;
      tried[start] = 1;
      for (let at = 0; at < part.length; at++) {
        const p = part[at]!;
        if (this.far(p) <= calm) flat++;
        for (const n of this.around(p)) {
          if (n < 0 || tried[n] || this.mark[n] === Mark.Ground || !this.isGround(n)) continue;
          tried[n] = 1;
          part.push(n);
        }
      }
      if (part.length < this.size * 0.0015 || flat < part.length * 0.75) continue;
      for (const p of part) this.remove(p);
      for (const p of part) {
        for (const n of [p - 1, p + 1, p - this.w, p + this.w]) {
          if (n < 0 || n >= this.size || this.mark[n]) continue;
          this.mark[n] = Mark.Rim;
          this.rim.push(n);
        }
      }
    }
  }
  /** Sıkıştırma kırıntıları: ürüne bağlı olmayan küçük noktalar da arka plandır. */
  sweepDust(): void {
    const labelled = new Uint8Array(this.size);
    const part = new Int32Array(this.size);
    const least = Math.max(12, this.size * 0.0006);
    for (let start = 0; start < this.size; start++) {
      if (this.mark[start] === Mark.Ground || labelled[start]) continue;
      let count = 0;
      part[count++] = start;
      labelled[start] = 1;
      for (let at = 0; at < count; at++) {
        for (const n of this.around(part[at]!)) {
          if (n < 0 || labelled[n] || this.mark[n] === Mark.Ground) continue;
          labelled[n] = 1;
          part[count++] = n;
        }
      }
      if (count < least) for (let i = 0; i < count; i++) this.remove(part[i]!);
    }
  }
  /** Ürün neredeyse yok olduysa arka planla aynı renktedir; hiçbir şey silinmediyse zemin düz değildir. */
  plausible(): boolean {
    return this.count <= this.size * 0.94 && this.count >= this.size * 0.05;
  }

  private brightness(p: number): number {
    const i = p * 4;
    return (this.px[i]! + this.px[i + 1]! + this.px[i + 2]!) / 3;
  }
  private isGrey(p: number): boolean {
    const i = p * 4;
    const [r, g, b] = [this.px[i]!, this.px[i + 1]!, this.px[i + 2]!];
    return Math.max(r, g, b) - Math.min(r, g, b) <= 12;
  }
  /**
   * Yumuşak gölge: arka plana bitişik, renksiz ve pürüzsüz geçişli bölge. Beyaz hale kalmasın diye gerçek
   * (siyah, yarı saydam) gölgeye çevrilir. Önce gevşek, ürüne taşarsa daha sıkı geçiş payıyla denenir.
   */
  softenShadow(): void {
    const { color, tolerance } = this.ground;
    const base = (color[0] + color[1] + color[2]) / 3;
    for (const step of [5, 3, 2, 1.2]) {
      const soft = this.growShadow(step, (p) => base - this.brightness(p) <= tolerance + 6);
      // Çok büyüyen bölge gölge değil, beyaz ya da gri ürünün kendisidir.
      if (!soft || soft.length > (this.size - this.count) * 0.7) continue;
      for (const p of soft) {
        const i = p * 4;
        const alpha = Math.max(0, 1 - this.brightness(p) / base);
        this.mark[p] = Mark.Shadow;
        this.px[i] = this.px[i + 1] = this.px[i + 2] = 0;
        this.px[i + 3] = Math.round(alpha * 255);
      }
      return;
    }
  }
  /** Gölge ürünün kenarında kendiliğinden biter; hâlâ ilerliyorsa ürüne taşmıştır (null). */
  private growShadow(step: number, starts: (p: number) => boolean): number[] | null {
    const { px, w, h } = this;
    const reach = Math.max(20, Math.max(w, h) * 0.08);
    const taken = new Uint8Array(this.size);
    const soft: number[] = [];
    for (const p of this.rim) {
      if (this.mark[p] === Mark.Ground || !this.isGrey(p) || !starts(p)) continue;
      taken[p] = 1;
      soft.push(p);
    }
    let layer = soft.length;
    let depth = 0;
    let at = 0;
    while (at < soft.length) {
      if (at === layer) {
        layer = soft.length;
        if (++depth > reach) return null;
      }
      const p = soft[at++]!;
      const light = this.brightness(p);
      for (const n of this.around(p)) {
        if (n < 0 || taken[n] || this.mark[n] === Mark.Ground || px[n * 4 + 3]! <= OPAQUE || !this.isGrey(n)) continue;
        const next = this.brightness(n);
        if (next <= 110 || Math.abs(next - light) > step) continue;
        taken[n] = 1;
        soft.push(n);
      }
    }
    return soft;
  }

  /**
   * Fotoğrafta ürünle beyazın karıştığı iki piksellik şerit. Beyaz payı çıkarılıp yerine içerideki ürün rengi,
   * saydamlıkla konur; ince beyaz çizgi kalmaz.
   */
  featherEdge(): void {
    const outside = (p: number): boolean => this.mark[p] === Mark.Ground || this.mark[p] === Mark.Shadow;
    const first = new Set<number>();
    const second = new Set<number>();
    const touch = (p: number): void => {
      for (const n of this.around(p)) if (n >= 0 && !outside(n)) first.add(n);
    };
    for (let i = 0; i < this.count; i++) touch(this.gone[i]!);
    for (const p of this.rim) if (this.mark[p] === Mark.Shadow) touch(p);
    for (const p of first) for (const n of this.around(p)) if (n >= 0 && !outside(n) && !first.has(n)) second.add(n);
    const before = new Uint8ClampedArray(this.px);
    this.blend(first, before, outside, 3, false);
    this.blend(second, before, outside, 2, true);
  }
  private blend(band: ReadonlySet<number>, before: Uint8ClampedArray, outside: (p: number) => boolean, reach: number, onlyStrong: boolean): void {
    const { px, w, h } = this;
    const { color } = this.ground;
    for (const p of band) {
      const x = p % w;
      const y = (p - x) / w;
      const own = distance(before, p, color);
      // Çevredeki, arka plandan en uzak renk ürünün kendi rengidir.
      let top = own;
      let from = p;
      for (let ny = Math.max(0, y - reach); ny <= Math.min(h - 1, y + reach); ny++) {
        for (let nx = Math.max(0, x - reach); nx <= Math.min(w - 1, x + reach); nx++) {
          const n = ny * w + nx;
          const value = outside(n) ? 0 : distance(before, n, color);
          if (value > top) {
            top = value;
            from = n;
          }
        }
      }
      // İkinci sırada yalnızca koyu ya da renkli üründeki belirgin beyazlık düzeltilir.
      if (onlyStrong && (top < 60 || own > top * 0.75)) continue;
      const i = p * 4;
      for (let c = 0; c < 3; c++) px[i + c] = before[from * 4 + c]!;
      px[i + 3] = Math.round((own / Math.max(1, top)) * 255);
    }
  }
  erase(): void {
    for (let i = 0; i < this.count; i++) this.px[this.gone[i]! * 4 + 3] = 0;
  }
}
