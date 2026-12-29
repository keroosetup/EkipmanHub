import { PlainError } from "../shared/errors";
import { tx } from "../shared/i18n";
import { isRealEndpoint, plainLabel } from "./endpoints";

/* Mikrofon denemesi: seviye göstergesi ve 5 saniyelik kayıt. Kayıt yalnızca bellekte durur. */
export type MicTest = "live" | "rec" | "play";
interface Listener {
  onState(state: MicTest | null): void;
  /** 0 - 100 */
  onLevel(level: number): void;
  onError(message: string): void;
}
const RECORD_TIME = 5000;
const METER_EVERY = 60;
const SAMPLES = 1024;
/** -60 dB sessizlik, 0 dB çubuğun sonu. */
const toLevel = (peak: number): number => Math.min(100, Math.max(0, (20 * Math.log10(peak + 1e-6) + 60) / 0.6));
export const noPermission = (): string => tx("Windows mikrofon izni vermiyor. Ayarlar, Gizlilik, Mikrofon bölümünden masaüstü uygulamalarına izin ver.");

async function openMic(name: string): Promise<MediaStream> {
  const list = await navigator.mediaDevices.enumerateDevices();
  const id = list.find((d) => d.kind === "audioinput" && isRealEndpoint(d) && plainLabel(d.label) === name)?.deviceId;
  if (!id) throw new PlainError(tx("Bu mikrofon şu an takılı değil."));
  return navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id }, noiseSuppression: false, echoCancellation: false, autoGainControl: false } });
}
function explainMic(e: unknown): string {
  if (e instanceof PlainError) return e.message;
  return e instanceof Error && e.name === "NotAllowedError" ? noPermission() : tx("Mikrofon açılamadı.");
}
export class MicTester {
  /** Süren iş; yenisi başlayınca eskisi durur. */
  private release: (() => void) | null = null;
  private turn = 0;
  constructor(private readonly on: Listener) {}

  stop(): void {
    this.turn++;
    this.release?.();
    this.release = null;
    this.on.onLevel(0);
    this.on.onState(null);
  }
  async start(name: string, record: boolean): Promise<void> {
    this.stop();
    const { turn } = this;
    try {
      const stream = await openMic(name);
      // Mikrofon açılırken durduruldu veya sayfadan çıkıldı.
      if (turn !== this.turn) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      this.watch(stream, record);
    } catch (e) {
      if (turn !== this.turn) return;
      this.stop();
      this.on.onError(explainMic(e));
    }
  }
  private watch(stream: MediaStream, record: boolean): void {
    const ctx = new AudioContext();
    const meter = ctx.createAnalyser();
    const samples = new Float32Array(SAMPLES);
    meter.fftSize = SAMPLES;
    ctx.createMediaStreamSource(stream).connect(meter);
    const timer = setInterval(() => {
      meter.getFloatTimeDomainData(samples);
      this.on.onLevel(toLevel(samples.reduce((peak, v) => Math.max(peak, Math.abs(v)), 0)));
    }, METER_EVERY);
    let recorder: MediaRecorder | null = null;
    let end: ReturnType<typeof setTimeout> | undefined;
    this.release = () => {
      clearInterval(timer);
      clearTimeout(end);
      if (recorder?.state === "recording") recorder.stop();
      for (const track of stream.getTracks()) track.stop();
      void ctx.close();
    };
    this.on.onState(record ? "rec" : "live");
    if (!record) return;
    const { turn } = this;
    const parts: Blob[] = [];
    recorder = new MediaRecorder(stream);
    recorder.addEventListener("dataavailable", (e) => parts.push(e.data));
    recorder.addEventListener("stop", () => {
      if (turn === this.turn) void this.play(new Blob(parts));
    });
    recorder.start();
    end = setTimeout(() => recorder?.stop(), RECORD_TIME);
  }
  private async play(recording: Blob): Promise<void> {
    this.stop();
    const { turn } = this;
    const ctx = new AudioContext();
    try {
      const source = ctx.createBufferSource();
      source.buffer = await ctx.decodeAudioData(await recording.arrayBuffer());
      if (turn !== this.turn) {
        void ctx.close();
        return;
      }
      this.release = () => void ctx.close();
      this.on.onState("play");
      source.connect(ctx.destination);
      source.addEventListener("ended", () => {
        if (turn === this.turn) this.stop();
      });
      source.start();
    } catch {
      void ctx.close();
      if (turn !== this.turn) return;
      this.stop();
      this.on.onError(tx("Kayıt çalınamadı. Yeniden dene."));
    }
  }
}
