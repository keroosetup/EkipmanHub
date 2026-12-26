/** Zaman damgalarından (ms) hız ölçümü. Duraklamalar (>50 ms) hesaba katılmaz. */
export function pollingStats(times: readonly number[]): { hz: number; peak: number } {
  const gaps: number[] = [];
  for (let i = 1; i < times.length; i++) { const g = times[i]! - times[i - 1]!; if (g > 0 && g <= 50) gaps.push(g); }
  if (gaps.length < 8) return { hz: 0, peak: 0 };
  const hz = 1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length);
  let peak = 0;
  for (let i = 0; i + 32 <= gaps.length; i += 16) peak = Math.max(peak, 32000 / gaps.slice(i, i + 32).reduce((a, b) => a + b, 0));
  return { hz: Math.round(hz), peak: Math.round(Math.max(peak, hz)) };
}
export const RATES = [125, 250, 500, 1000, 2000, 4000, 8000] as const;
export const nearestRate = (hz: number): number => RATES.reduce((a, b) => (Math.abs(Math.log(b / hz)) < Math.abs(Math.log(a / hz)) ? b : a));
/**
 * Hız = gelen rapor sayısı ÷ gerçek süre. Olayların kendi zaman damgası kaba olduğundan aralık değil sayı ölçülür.
 * Her parça {t: ms, n: rapor}; el durduğunda (20 ms'den uzun boşluk) pencere baştan başlar.
 */
export class RateCounter {
  private parts: { t: number; n: number }[] = [];
  best = 0;
  constructor(private span = 500) {}
  add(t: number, n: number) { const last = this.parts.at(-1); if (last && t - last.t > 20) this.parts = []; this.parts.push({ t, n }); }
  now(t: number): number {
    const last = this.parts.at(-1); if (!last || t - last.t > 60) return 0;
    while (this.parts.length > 2 && last.t - this.parts[0]!.t > this.span) this.parts.shift();
    const time = last.t - this.parts[0]!.t; if (time < this.span * 0.6) return 0;
    const hz = Math.round((this.parts.slice(1).reduce((s, p) => s + p.n, 0) * 1000) / time); this.best = Math.max(this.best, hz); return hz;
  }
}
/** Bırakma ile yeniden basma arası insan için imkânsız kadar kısaysa switch sıçraması sayılır. */
export const DOUBLE_CLICK_MS = 50, CHATTER_MS = 25;
export class BounceDetector {
  private up = new Map<string | number, number>();
  constructor(private limit: number) {}
  down(key: string | number, t: number): number | null { const u = this.up.get(key); this.up.delete(key); return u != null && t - u < this.limit ? t - u : null; }
  release(key: string | number, t: number) { this.up.set(key, t); }
}
export const stickOffset = (x: number, y: number): number => Math.min(1, Math.hypot(x, y));
/** Önerilen ölü bölge: ölçülen en büyük boşta sapma + %2 pay. */
export const suggestedDeadzone = (rest: number): number => Math.min(1, Math.ceil((rest + 0.02) * 100 - 1e-6) / 100);
