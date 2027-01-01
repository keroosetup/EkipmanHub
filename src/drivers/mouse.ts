import type { MouseStatus } from "@openmouse/protocol/drivers";
import type { DpiLimits, DpiStage, Lod, MouseClient, MouseState } from "../shared/types";
import { Library } from "./library";
import { lastWritten, remember } from "./last-written";
import { lightOf, receiver } from "./receiver";
import { wlExtras } from "./wlmouse";

const LODS: readonly Lod[] = ["Low", "Medium", "High"];
/** Üç kaldırma mesafesinin hepsini almayan aileler: sürücü bunu durumda bildirmiyor, desteklenmeyeni yazarken hata veriyor. */
const FEW_LODS: Record<string, readonly Lod[]> = { rawm: ["Low", "High"], "egg-ot": ["Medium", "High"], "lamzu-atlantis": ["Low", "Medium"] };
const LOD_MM: Record<Lod, readonly string[]> = { Low: ["0.7 mm"], Medium: ["1 mm", "1.0 mm"], High: ["2 mm", "2.0 mm"] };
function lodChoices(st: MouseStatus): readonly Lod[] {
  if (st.supportedLiftOffDistances) return st.supportedLiftOffDistances;
  if (st.ui?.family === "lamzu-atlantis" && st.liftOffScale) return LODS.filter((x) => scaleCode(st, x) !== null);
  // Endgame Gear: seçenekler milimetre olarak gelir.
  const { eggLodOptions } = st as { eggLodOptions?: readonly string[] };
  if (eggLodOptions) return LODS.filter((x) => LOD_MM[x].some((mm) => eggLodOptions.includes(mm)));
  return FEW_LODS[st.ui?.family ?? ""] ?? LODS.filter((x) => x !== "Low" || !st.ui?.hideLodLow);
}
/** Scyrox V8S'te mesafe beş adımlı bir ölçektir: her kademeye kendi aralığındaki adım karşılık gelir. */
const STOP_MM: Record<Lod, (mm: readonly number[]) => number | undefined> = {
  Low: (mm) => mm.find((x) => x < 1),
  Medium: (mm) => mm.find((x) => x >= 1 && x < 1.5),
  High: (mm) => mm.findLast((x) => x >= 1.5),
};
function scaleCode(st: MouseStatus | null, lod: Lod): number | null {
  const mm = st?.ui?.family === "lamzu-atlantis" ? st.liftOffScale?.millimetresByCode : undefined;
  const at = mm && STOP_MM[lod](mm);
  return mm && at !== undefined ? mm.indexOf(at) + 1 : null;
}
/** Yazılan ama geri okunamayan tek ayar: HyperX Pulsefire Haste Hz için hep 1000, Microsoft Classic IntelliMouse Windows'ta DPI için hep 1600 der. */
function unreadOf(st: MouseStatus | null): "polling" | "dpi" | null {
  if (st?.ui?.family === "hyperx") return "polling";
  return st?.brand === "Microsoft" && st.name.startsWith("Classic") ? "dpi" : null;
}
/** Ayarını geri bildirmeyen mouse'lar: değerler okunmuyor, son yazılan ya da varsayılan gösteriliyor. */
const isBlind = (st: MouseStatus): boolean => st.ui?.valuesVerified === false && (/^(SteelSeries|Glorious)$/.test(st.brand) || /cannot (report|be read back)/i.test(`${st.ui.pollingNote ?? ""} ${st.ui.statusNote ?? ""}`));
/** Kademenin X ve Y değerini birlikte yazan sürücü yöntemi; adı markadan markaya değişir. Yoksa Y hep X ile aynı yazılır. */
type AxesWriter = (stage: number, x: number, y: number) => Promise<unknown>;
function axesWriter(lib: Library, st: MouseStatus | null): AxesWriter | null {
  const by = (method: string): AxesWriter => (stage, x, y) => lib.call(method, stage, x, y);
  if (!st?.dpiStagesY) return null;
  if (lib.has("setDpiStageAxes")) return by("setDpiStageAxes");
  // Yöntem bütün Lamzu'larda var ama yalnızca LunaFury'de çalışıyor.
  if (st.lunafury && lib.has("setLunaFuryDpiStageAxes")) return by("setLunaFuryDpiStageAxes");
  // WLMOUSE Y'yi üçüncü değer olarak alır. Öteki sürücülerde üçüncü değer başka bir şeydir (ASUS'ta renk).
  return lib.has("setSeparateDpiAxes") ? by("setDpiStageValue") : null;
}
/** LEOBOG GM3 tuş görevlerini bildirmez: liste fabrika ayarıdır ve tek tuşu değiştirmek ötekileri de ona çevirir. */
const unknownButtons = (st: MouseStatus): boolean => /first remap requires confirmation/i.test(st.ui?.statusNote ?? "");
const hasStages = (st: MouseStatus, lib: Library): boolean => !!st.dpiStages?.length && (lib.has("setDpiStageValue") || !!axesWriter(lib, st));

function dpiLimits(st: MouseStatus, lib: Library, count: number): DpiLimits | null {
  // Attack Shark'ın 25a7 ailesinde DPI yazma daha yok: seçenek listesi var, yazınca hata veriyor.
  if (st.ui?.family === "attackshark" && lib.device?.vendorId === 0x25a7) return null;
  const editor = st.ui?.dpiStageEditor;
  if (editor) {
    return { min: editor.minDpi, max: editor.maxDpi, step: editor.stepDpi, maxStages: editor.maxStages, countEditable: editor.countEditable !== false && lib.has("setDpiStageCount") };
  }
  const options = lib.now<number[]>("getDpiOptions");
  const [min, next] = options ?? [];
  const max = options?.at(-1);
  if (min === undefined || next === undefined || max === undefined) return null;
  // A4Tech DPI'ı 44'lük dilimlerle tutar ve dilimin ortasını bildirir.
  return { min, max, step: next - min, maxStages: count, countEditable: false, ...(st.ui?.family === "a4tech" ? { near: 44 } : {}) };
}
function shownName(st: MouseStatus): string {
  if (!st.name.toLowerCase().startsWith(st.brand.toLowerCase())) return `${st.brand} ${st.name}`;
  // "Attack Shark mouse (1d57:fa60)": numara kullanıcıya bir şey söylemez.
  return st.name.replace(/^(Attack Shark mouse) \(.*\)$/, "$1");
}

/** Kitaplığın durum nesnesi → uygulamanın durum nesnesi. */
export function mapMouse(st: MouseStatus, lib: Library): MouseState {
  const ui = st.ui ?? {};
  const ready = ui.settingsReady !== false;
  const shown = <T>(value: T, hidden?: boolean): T | null => (ready && !hidden ? value : null);
  const many = hasStages(st, lib);
  const stages = many ? (st.dpiStages ?? []) : [st.dpi];
  const limits = dpiLimits(st, lib, stages.length);
  const rates = st.supportedPollingRates ?? lib.now<number[]>("getSupportedPollingRates") ?? [];
  const processing = ui.hideProcessingCard;
  // MCHOSE MagDock mouse değil, ışıklı şarj tabanıdır: ayar ızgarası olmasa da ışığı değişir.
  const lit = (ready || ui.family === "mchose-dock") && st.lighting;
  return {
    name: shownName(st),
    firmware: st.firmware ?? [],
    ...(ready && isBlind(st) ? { blind: true } : {}),
    online: !ui.receiverOnly,
    connection: st.connectionType ?? null,
    batteryPercent: st.batteryPercent,
    charging: /^(Charging|Almost)/.test(st.batteryState),
    dpi: st.dpi,
    ...(ready && limits ? { dpiStages: stages, dpiStagesY: many ? st.dpiStagesY : [st.dpiY ?? st.dpi], dpiStageColors: many ? st.dpiStageColors : undefined, dpiLimits: limits } : {}),
    ...(many ? { activeDpiStage: st.activeDpiStage } : {}),
    // Kademe tablosunda Y ancak sürücü onu hem okuyup hem yazabiliyorsa ayrı düzenlenir: Razer'ın tablosuna ve Endgame Gear'a Y yazılamıyor.
    separateAxes: many ? !!axesWriter(lib, st) && (!!st.supportsSeparateDpiAxes || stages.some((x, i) => x !== st.dpiStagesY?.[i])) : !!st.supportsSeparateDpiAxes && st.brand !== "Endgame Gear",
    pollingRateHz: st.pollingRateHz,
    pollingRates: ready && !ui.pollingReadOnly && !ui.hidePollingCard ? rates : [],
    // MCHOSE V3 mesafeyi adım adım alır; üç kademeye karşılığı yok.
    lod: shown(st.liftOffDistance, ui.family === "mchose-v3"),
    lods: [...lodChoices(st)],
    debounceMs: shown(st.debounceMs),
    debounceOptions: lib.now<number[]>("getDebounceOptions"),
    debounceMax: lib.now<number>("getDebounceMaxMs"),
    sleepSeconds: shown(st.sleepTimeout, ui.hideSleepCard),
    sleepOptions: lib.now<number[]>("getSleepOptions"),
    motionSync: shown(st.motionSync, processing || ui.hideMotionSync),
    angleSnapping: shown(st.angleSnapping, processing || ui.hideAngleSnapping),
    rippleControl: shown(st.rippleControl, processing || ui.hideRippleControl),
    // VAXEE kabloyla yalnızca rekabetçi modda çalışır, kapatılamaz.
    performanceMode: shown(st.performanceMode ?? st.hyperMode, st.brand === "VAXEE" && st.connectionType === "Wired"),
    turboMode: shown(st.turboMode),
    longRangeMode: shown(st.longRangeMode),
    ...(ready && st.buttonMappings && st.buttonOptions && !unknownButtons(st) ? { buttons: st.buttonMappings, buttonOptions: st.buttonOptions } : {}),
    lighting: lit ? lightOf(lit) : null,
  };
}

/** Fantech sürücüsü DPI'ı ve Hz'i aynı anda sorup ikisine de son sorunun cevabını okuyor: sorular sıraya konur. */
function inTurn(lib: Library): void {
  if (!lib.has("sendCommand", "sendQuery", "readResponse", "getReportRate")) return;
  const own = lib.raw as { sendCommand(...args: unknown[]): Promise<unknown> };
  const ask = own.sendCommand.bind(own);
  let queue: Promise<unknown> = Promise.resolve();
  own.sendCommand = (...args) => {
    const next = queue.then(() => ask(...args));
    queue = next.catch(() => undefined);
    return next;
  };
}
export function wrapMouse(raw: object): MouseClient {
  const lib = new Library(raw);
  inTurn(lib);
  const wl = wlExtras(lib);
  let rx = receiver(lib);
  const keep = remember(raw, lib.device);
  const memory = lastWritten(lib.device);
  let last: MouseStatus | null = null;
  /* VXE R1 SE'nin alıcısı bu üç ayarı anında uygular ama belleğine yazmaz: okuyunca eskisini söyler. Yazılan, bağlantı boyunca burada durur. */
  const live: Partial<Pick<MouseState, "lod" | "debounceMs" | "angleSnapping">> = {};
  const isLive = (): boolean => lib.now<boolean>("usesR1LiveSettings") === true;

  const readStatus = async (): Promise<MouseState> => {
    const st = await lib.call<MouseStatus>("readStatus");
    if (!last) {
      // Bazı sürücüler (LEOBOG GM3, AULA SC380 Pro, KMART) modeli ilk okumada tanır ve ayar yöntemlerini ondan sonra ekler.
      rx = receiver(lib);
      Object.assign(client, writers());
    }
    last = st;
    const talks = st.ui?.settingsReady !== false || st.ui.receiverOnly || st.ui.family === "mchose-dock";
    const own = talks ? rx.read(st) : {};
    const more = await wl?.read(st);
    const unread = unreadOf(st);
    const wrote = unread && Number(memory.get()[unread] ?? 0);
    const shown = wrote ? { ...st, ...(unread === "dpi" ? { dpi: wrote, dpiY: wrote } : { pollingRateHz: wrote }) } : st;
    const notRead = [...(unread ? [unread] : []), ...(isLive() ? ["lod", "debounce", "angleSnapping"] : [])];
    return { ...mapMouse(shown, lib), ...live, ...(notRead.length ? { unread: notRead } : {}), ...own, ...more, dongleLight: more?.dongleLight ?? own.dongleLight ?? null };
  };
  const setPollingRate = async (hz: number): Promise<void> => {
    await lib.call("setPollingRate", hz);
    if (unreadOf(last) === "polling") memory.set({ polling: hz });
  };
  const setLod = async (lod: Lod): Promise<void> => {
    const code = scaleCode(last, lod);
    if (code !== null) await lib.call("setLiftOffScale", code);
    // Finalmouse Starlight X mesafeyi ayrı bir komutla, milimetre olarak alır.
    else if (last?.finalmouseIsSlx) await lib.call("setPawLodMm", lod === "High" ? 2 : 1);
    else await lib.call("setLiftOffDistance", lod);
    if (isLive()) live.lod = lod;
  };
  const setDebounce = async (ms: number): Promise<void> => {
    await lib.call("setDebounceTime", ms);
    if (isLive()) live.debounceMs = ms;
  };
  const setAngleSnapping = async (on: boolean): Promise<void> => {
    await lib.call("setAngleSnapping", on);
    if (isLive()) live.angleSnapping = on;
  };
  const setDpiStages = async (next: DpiStage[]): Promise<void> => {
    const now = last?.dpiStages ?? [];
    const [first] = next;
    if (!first) return;
    if (!last || !hasStages(last, lib)) {
      await lib.call("setDpi", first.x, first.y);
      if (unreadOf(last) === "dpi") memory.set({ dpi: first.x });
      return;
    }
    const both = axesWriter(lib, last);
    if (next.length !== now.length) await lib.call("setDpiStageCount", next.length);
    for (const [i, stage] of next.entries()) {
      const y = last.dpiStagesY?.[i] ?? now[i];
      if (now[i] !== stage.x || y !== stage.y) await (both ? both(i, stage.x, stage.y) : lib.call("setDpiStageValue", i, stage.x));
      if (stage.color && lib.has("setDpiStageColor") && last.dpiStageColors?.[i]?.toLowerCase() !== stage.color.toLowerCase()) await lib.call("setDpiStageColor", i, stage.color);
    }
  };
  const writers = (): Partial<MouseClient> => {
    const all: Partial<MouseClient> = {
      setPollingRate: lib.has("setPollingRate") ? setPollingRate : undefined,
      setActiveDpiStage: lib.writer("setActiveDpiStage"),
      setLod: lib.has("setLiftOffDistance") ? setLod : undefined,
      setDebounce: lib.has("setDebounceTime") ? setDebounce : undefined,
      setSleep: lib.writer("setSleepTimeout"),
      setMotionSync: lib.writer("setMotionSync"),
      setAngleSnapping: lib.has("setAngleSnapping") ? setAngleSnapping : undefined,
      setRippleControl: lib.writer("setRippleControl"),
      setPerformanceMode: lib.writer("setPerformanceMode", "setHyperMode"),
      setTurboMode: lib.writer("setTurboMode"),
      setLongRangeMode: lib.writer("setLongRangeMode"),
      setButton: lib.has("setButtonMapping") ? (button, action) => lib.call("setButtonMapping", button, action) : undefined,
      ...rx.writes,
      ...(wl?.setLight ? { setDongleLight: wl.setLight } : {}),
      setDpiStages: lib.has("setDpi") || lib.has("setDpiStageValue") ? setDpiStages : undefined,
    };
    return keep ? afterWrite(all, keep) : all;
  };
  const client: MouseClient = {
    open: async () => {
      if (lib.has("open")) await lib.call("open");
    },
    close: async () => {
      if (lib.has("close")) await lib.call("close");
    },
    readStatus,
    ...writers(),
  };
  return client;
}
/** Her yazmanın ardından keep çağrılır. */
function afterWrite(writers: Partial<MouseClient>, keep: () => void): Partial<MouseClient> {
  const entries = Object.entries(writers) as [string, unknown][];
  return Object.fromEntries(
    entries.map(([name, job]) => {
      if (!name.startsWith("set") || typeof job !== "function") return [name, job];
      const write = job as (...args: unknown[]) => Promise<unknown>;
      return [name, async (...args: unknown[]) => write(...args).then((done) => (keep(), done))];
    }),
  );
}
