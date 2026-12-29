import { BANDS, preamp } from "./modes";

/* Windows'un sesi → ekolayzer → kulaklık */
const Q = 1.41;
const SMOOTH = 0.03;
const toLevel = (db: number): number => 10 ** (db / 20);
export interface Chain {
  pre: GainNode;
  bands: BiquadFilterNode[];
  out: AudioNode;
}
export function chain(ctx: BaseAudioContext, gains: readonly number[]): Chain {
  const pre = ctx.createGain();
  pre.gain.value = toLevel(preamp(gains));
  let out: AudioNode = pre;
  const bands = BANDS.map((frequency, i) => {
    const band = ctx.createBiquadFilter();
    band.type = "peaking";
    band.frequency.value = frequency;
    band.Q.value = Q;
    band.gain.value = gains[i] ?? 0;
    out = out.connect(band);
    return band;
  });
  return { pre, bands, out };
}
/** Bu sürede ses gelip gelmediğine bakılır: 32768 örnek, 48 kHz'te 0,7 saniye. */
const LISTEN = 32768;
const AUDIBLE = 1e-4;

/** Çalışan ses yolu: Windows'tan alınan ses, ekolayzer ve kulaklık çıkışı. */
export class SoundPath {
  private constructor(
    private readonly stream: MediaStream,
    private readonly ctx: AudioContext,
    private readonly eq: Chain,
    private readonly ear: AnalyserNode,
  ) {}
  /** onLost: ses yolu kendiliğinden koptu. "output": kulaklığa ses verilemedi; "input": Windows akışı kesti. */
  static async start(sink: string, gains: readonly number[], onLost: (path: SoundPath, why: "output" | "input") => void): Promise<SoundPath | null> {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 1 }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    let ctx: AudioContext | null = null;
    try {
      for (const track of stream.getVideoTracks()) {
        track.stop();
        stream.removeTrack(track);
      }
      const [track] = stream.getAudioTracks();
      if (!track) throw new Error("Ses izi yok");
      const context = new AudioContext({ latencyHint: "interactive" }) as AudioContext & { setSinkId(id: string): Promise<void> };
      ctx = context;
      const eq = chain(context, gains);
      let path: SoundPath | null = null;
      let broken = false;
      // Kulaklık açılamazsa ses başka bir çıkışa kaymasın: mod kapanır, Windows eski haline döner.
      context.addEventListener("error", () => {
        broken = true;
        if (path) onLost(path, "output");
      });
      await context.setSinkId(sink);
      const source = context.createMediaStreamSource(stream);
      const ear = context.createAnalyser();
      ear.fftSize = LISTEN;
      source.connect(eq.pre);
      source.connect(ear);
      eq.out.connect(context.destination);
      await context.resume();
      if (broken) throw new Error("Kulaklık açılamadı");
      const made = new SoundPath(stream, context, eq, ear);
      path = made;
      track.addEventListener("ended", () => onLost(made, "input"));
      return made;
    } catch {
      for (const track of stream.getTracks()) track.stop();
      void ctx?.close().catch(() => undefined);
      return null;
    }
  }
  /** Modu sesi kesmeden, yumuşak geçişle değiştirir. */
  ramp(gains: readonly number[]): void {
    const now = this.ctx.currentTime;
    this.eq.pre.gain.setTargetAtTime(toLevel(preamp(gains)), now, SMOOTH);
    for (const [i, band] of this.eq.bands.entries()) band.gain.setTargetAtTime(gains[i] ?? 0, now, SMOOTH);
  }
  /** Son yarım saniyede Windows'tan gerçekten ses geldi mi? */
  hears(): boolean {
    const samples = new Float32Array(this.ear.fftSize);
    this.ear.getFloatTimeDomainData(samples);
    return samples.some((x) => Math.abs(x) > AUDIBLE);
  }
  stop(): void {
    for (const track of this.stream.getTracks()) track.stop();
    void this.ctx.close().catch(() => undefined);
  }
}
