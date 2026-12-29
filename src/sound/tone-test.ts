import { tx } from "../shared/i18n";
import { chain } from "./graph";

/* Kulaklık denemesi: sol-sağ kanal sesi ve 20 Hz - 20.000 Hz taraması. */
interface Tone {
  /** Ses çıkışının numarası; boşsa Windows'un varsayılanı. */
  sink: string;
  /** 1 - 100 */
  volume: number;
  /** -1 sol, 0 ikisi, 1 sağ */
  pan: number;
  sweep: boolean;
  /** Verilirse ses bu ekolayzer ayarından geçer. */
  eq?: readonly number[] | undefined;
}
interface Listener {
  /** Çalarken ne çaldığı yazar, durunca boş gelir. */
  onState(text: string): void;
  onError(message: string): void;
}
const LOW = 20;
const HIGH = 20_000;
const SWEEP_TIME = 20;
const TONE_TIME = 1.5;
const TONE = 440;
/** En yüksek ayarda bile sesin yarısı verilir: kulak korunur. */
const MAX_GAIN = 0.5;
const channelText = (pan: number): string => (pan < 0 ? tx("Sol kanal") : pan > 0 ? tx("Sağ kanal") : tx("İki kanal"));

export class ToneTester {
  private live: { ctx: AudioContext; timer?: ReturnType<typeof setInterval> } | null = null;
  constructor(private readonly on: Listener) {}

  stop(): void {
    clearInterval(this.live?.timer);
    void this.live?.ctx.close().catch(() => undefined);
    this.live = null;
    this.on.onState("");
  }
  async play({ sink, volume, pan, sweep, eq }: Tone): Promise<void> {
    this.stop();
    const ctx = new AudioContext() as AudioContext & { setSinkId(id: string): Promise<void> };
    const mine: { ctx: AudioContext; timer?: ReturnType<typeof setInterval> } = { ctx };
    this.live = mine;
    try {
      if (sink) await ctx.setSinkId(sink);
    } catch {
      if (this.live !== mine) return;
      this.stop();
      this.on.onError(tx("Bu ses çıkışı açılamadı. Listeden başka bir çıkış seç."));
      return;
    }
    // Çıkış açılırken durduruldu veya başka ses istendi.
    if (this.live !== mine) return;
    const start = ctx.currentTime;
    const length = sweep ? SWEEP_TIME : TONE_TIME;
    const level = (volume / 100) * MAX_GAIN;
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    const side = ctx.createStereoPanner();
    side.pan.value = pan;
    // Ses yumuşak başlar ve biter: kulaklıkta tık sesi çıkmaz.
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.05);
    gain.gain.setValueAtTime(level, start + length - 0.1);
    gain.gain.linearRampToValueAtTime(0, start + length);
    if (sweep) {
      tone.frequency.setValueAtTime(LOW, start);
      tone.frequency.exponentialRampToValueAtTime(HIGH, start + length);
      const show = (): void => this.on.onState(`${Math.round(LOW * (HIGH / LOW) ** Math.min(1, (ctx.currentTime - start) / length))} Hz`);
      show();
      mine.timer = setInterval(show, 100);
    } else {
      tone.frequency.value = TONE;
      this.on.onState(channelText(pan));
    }
    let tail: AudioNode = tone.connect(gain);
    if (eq) {
      const filter = chain(ctx, eq);
      tail.connect(filter.pre);
      tail = filter.out;
    }
    tail.connect(side).connect(ctx.destination);
    tone.addEventListener("ended", () => {
      if (this.live === mine) this.stop();
    });
    tone.start(start);
    tone.stop(start + length);
  }
}
