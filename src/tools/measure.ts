/* Testler ekranının hesapları. */

export const RATES = [125, 250, 500, 1000, 2000, 4000, 8000] as const;
export const nearestRate = (hz: number): number => RATES.reduce<number>((a, b) => (Math.abs(Math.log(b / hz)) < Math.abs(Math.log(a / hz)) ? b : a), RATES[0]);

/**
 * Hız = gelen rapor sayısı ÷ gerçek süre. Olayların kendi zaman damgası kaba olduğundan aralık değil sayı ölçülür.
 * Her parça {t: ms, n: rapor}; el durduğunda (20 ms'den uzun boşluk) pencere baştan başlar.
 */
export class RateCounter {
  private parts: { t: number; n: number }[] = [];
  best = 0;
  constructor(private readonly span = 500) {}
  add(t: number, n: number): void {
    const last = this.parts.at(-1);
    if (last && t - last.t > 20) this.parts = [];
    this.parts.push({ t, n });
  }
  now(t: number): number {
    const last = this.parts.at(-1);
    if (!last || t - last.t > 60) return 0;
    let first = this.parts[0] ?? last;
    while (this.parts.length > 2 && last.t - first.t > this.span) {
      this.parts.shift();
      first = this.parts[0] ?? last;
    }
    const time = last.t - first.t;
    if (time < this.span * 0.6) return 0;
    const reports = this.parts.slice(1).reduce((sum, p) => sum + p.n, 0);
    const hz = Math.round((reports * 1000) / time);
    this.best = Math.max(this.best, hz);
    return hz;
  }
}

/** Bırakma ile yeniden basma arası insan için imkânsız kadar kısaysa switch sıçraması sayılır (ms). */
export const DOUBLE_CLICK_MS = 50;
export const CHATTER_MS = 25;
export class BounceDetector {
  private readonly up = new Map<string | number, number>();
  constructor(private readonly limit: number) {}
  /** Şüpheli basışta aradaki süre, değilse null. */
  down(key: string | number, t: number): number | null {
    const released = this.up.get(key);
    this.up.delete(key);
    return released !== undefined && t - released < this.limit ? t - released : null;
  }
  release(key: string | number, t: number): void {
    this.up.set(key, t);
  }
}
