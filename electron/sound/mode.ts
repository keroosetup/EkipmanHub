import type { SoundEnd, SoundFlow } from "../../src/shared/api";
import type { WindowsHelper } from "./helper";

/**
 * Ses modu: Windows'un sesi geçici bir çıkışa alınır, ekran o sesi yakalayıp ekolayzerden geçirir ve kulaklığa verir.
 * İlk yol programların sesini çıkış susturulmadan önce alır. İkincisi çıkışın kendisini dinler; bazı sürücüler
 * susturulan çıkışı ona sessiz verir.
 */
export type Way = "loopbackWithoutChrome" | "loopback";
const WAYS: readonly Way[] = ["loopbackWithoutChrome", "loopback"];
const EVERY = 250;
const PLAYING = 0.01;
const REACHED = 0.0005;
/** Bu kadar kez üst üste sessizlik gelirse öbür yola geçilir. */
const MAX_SILENT = 3;
const SAMPLES = 6;

/** Ekrandan istenenler. */
export interface Screen {
  /** Sesi bu yolla yakalayıp kulaklığa vermeye başlar. */
  capture(way: Way): Promise<boolean>;
  /** Yakalanan seste gerçekten ses var mı? */
  hears(): Promise<boolean>;
  flow(state: SoundFlow): void;
  end(why: SoundEnd): void;
}
/** Çalışan modun izlenmesi: Windows'ta ses çalıyor ama bize sessizlik geliyorsa öbür yola geçilir; o da olmazsa her şey geri alınır. */
class Watch {
  private timer: ReturnType<typeof setInterval> | undefined;
  private asking = false;
  private ticks = 0;
  private silent = 0;
  private heard = false;
  private reached = 0;
  private lost = 0;
  constructor(
    private readonly helper: WindowsHelper,
    private readonly screen: Screen,
    private way: number,
  ) {
    this.timer = setInterval(() => void this.tick(), EVERY);
  }
  get over(): boolean {
    return this.timer === undefined;
  }
  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
  private async tick(): Promise<void> {
    if (this.asking || this.over) return;
    this.asking = true;
    try {
      // Klavyedeki ses düğmeleri kulaklığı kısıp açmaya devam etsin.
      const state = await this.helper.sync();
      if (this.over) return;
      const end: SoundEnd | null = state === "ok" ? ((await this.listen()) ? null : "silent") : state;
      if (this.over || !end) return;
      this.stop();
      this.screen.end(end);
    } finally {
      this.asking = false;
    }
  }
  /** false: hiçbir yoldan ses gelmiyor. */
  private async listen(): Promise<boolean> {
    if (this.helper.peak < PLAYING || ++this.ticks % 2) return true;
    if (this.heard) {
      this.measure();
      return true;
    }
    this.heard = await this.screen.hears();
    if (this.heard || ++this.silent < MAX_SILENT) return true;
    this.silent = 0;
    while (++this.way < WAYS.length) {
      const next = WAYS[this.way];
      if (this.over || (next && (await this.screen.capture(next)))) return true;
    }
    return false;
  }
  /** Ses kulaklığın çıkışından gerçekten geçiyor mu: ilk birkaç ölçümden sonra söylenir. */
  private measure(): void {
    if (this.reached + this.lost >= SAMPLES) return;
    if (this.helper.reach > REACHED) this.reached++;
    else this.lost++;
    if (this.reached + this.lost === SAMPLES) this.screen.flow(this.reached ? "ok" : "lost");
  }
}
export class SoundMode {
  private watch: Watch | null = null;
  constructor(
    private readonly helper: WindowsHelper,
    private readonly screen: Screen,
  ) {}
  get on(): boolean {
    return this.watch !== null;
  }
  /** Başladıysa null; başlayamadıysa nedeni (failed: ses hiçbir yoldan alınamadı). */
  async start(headset: string, failed: () => string): Promise<string | null> {
    this.forget();
    const problem = await this.helper.route(headset);
    if (problem) return problem;
    for (const [i, way] of WAYS.entries()) {
      if (!(await this.screen.capture(way))) continue;
      this.watch = new Watch(this.helper, this.screen, i);
      this.screen.flow("wait");
      return null;
    }
    await this.helper.unroute();
    return failed();
  }
  async stop(restore = true): Promise<void> {
    this.forget();
    await this.helper.unroute(restore);
  }
  private forget(): void {
    this.watch?.stop();
    this.watch = null;
  }
}
