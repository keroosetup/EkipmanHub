import { tidy, type Records } from "./adopt";
import { create } from "zustand";
import type { Product } from "../shared/products";
import type { UpdateState } from "../shared/release";
import type { Device, KeyboardClient, KeyboardState, KeySetting, Macro, MouseClient, MouseState, RawHid } from "../shared/types";
import type { KnownDevice } from "./known";
import { trouble } from "./log";
import type { Profile } from "./profiles";
import { saved, type CustomDevice } from "./storage";

/** Bir ayarın son yazılışının sonucu. */
export type Outcome =
  | { state: "busy" }
  /** blind: cihaz geri bildirmiyor, yazıldı ama okunup karşılaştırılamadı. */
  | { state: "verified"; blind?: boolean }
  | { state: "mismatch"; got: string; note?: string }
  | { state: "error"; message: string };

interface SessionBase {
  keys: Record<string, KeySetting>;
  loading: boolean;
  error: string | null;
  outcomes: Record<string, Outcome>;
  /** Bağlandığı andaki ayarlar; "ilk haline döndür" bunu kullanır. */
  original: Profile | null;
}
export type LiveSession = SessionBase &
  ({ kind: "mouse"; client: MouseClient | null; status: MouseState } | { kind: "keyboard"; client: KeyboardClient | null; status: KeyboardState } | { kind: "none"; client: null; status: null });
export type Sessions = Readonly<Record<string, LiveSession | undefined>>;

export type View = { page: "home" } | { page: "device"; id: string } | { page: "tests" } | { page: "catalog" } | { page: "macros" } | { page: "case" };
export interface Notice {
  text: string;
  tone: "ok" | "bad";
}
export interface HubState {
  /** Bilgisayarın bildirdiği HID arayüzleri ve ses aygıtları. */
  raw: readonly RawHid[];
  audio: readonly Device[];
  scanned: boolean;
  scanError: string | null;
  sessions: Sessions;

  showDemo: boolean;
  showUnknown: boolean;
  custom: readonly CustomDevice[];
  kinds: Readonly<Record<string, "mouse" | "keyboard">>;
  picks: Readonly<Record<string, Product>>;
  colors: Readonly<Record<string, string>>;
  photos: Readonly<Record<string, string>>;
  hidden: readonly string[];
  /** Bu bilgisayara bugüne kadar takılan klavye, mouse ve kulaklıklar. */
  known: readonly KnownDevice[];
  batteryAlert: boolean;
  profiles: readonly Profile[];
  macros: readonly Macro[];
  products: readonly Product[];

  view: View;
  tabs: readonly string[];
  /** Üretici sayfası açık olan cihaz: sayfa cihazla konuşurken uygulama aradan çekilir. */
  site: string | null;
  /** Açık menü ve pencere sayısı: üretici sayfası bunların üstünü örtmesin diye gizlenir. */
  overlays: number;
  notice: Notice | null;

  version: string;
  /** Microsoft Store'dan kuruldu: güncelleme ve açılışta başlatma Windows'a aittir. */
  fromStore: boolean;
  update: UpdateState;
  /** Kullanıcı güncellemeyi başlattı: iniş ilerlemesi üstteki şeritte görünür. */
  updating: boolean;
}
type Saved = Pick<HubState, keyof Records>;
export function saveRecords(r: Saved): void {
  saved.picks.set({ ...r.picks });
  saved.colors.set({ ...r.colors });
  saved.photos.set({ ...r.photos });
  saved.kinds.set({ ...r.kinds });
  saved.hidden.set([...r.hidden]);
  saved.known.set([...r.known]);
  saved.custom.set([...r.custom]);
}
const readRecords = (): Saved => ({ picks: saved.picks.get(), colors: saved.colors.get(), photos: saved.photos.get(), kinds: saved.kinds.get(), hidden: saved.hidden.get(), known: saved.known.get(), custom: saved.custom.get() });
const found = readRecords();
const records = tidy(found);
if (JSON.stringify(records) !== JSON.stringify(found)) saveRecords(records);
export const useHub = create<HubState>(() => ({
  raw: [],
  audio: [],
  scanned: false,
  scanError: null,
  sessions: {},
  showDemo: saved.demo.get(),
  showUnknown: saved.showUnknown.get(),
  ...records,
  batteryAlert: saved.batteryAlert.get(),
  profiles: saved.profiles.get(),
  macros: saved.macros.get(),
  products: [],
  view: { page: "home" },
  tabs: [],
  site: null,
  overlays: 0,
  notice: null,
  version: "",
  fromStore: false,
  update: { state: "idle" },
  updating: false,
}));
export const { setState: setHub, getState: getHub } = useHub;

const NOTICE_TIME = 5000;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
/** Altta beş saniye görünen haber. Metin çevrilmiş gelir. */
export function notify(text: string, tone: Notice["tone"] = "ok"): void {
  if (tone === "bad") trouble("Bildirim", text);
  clearTimeout(noticeTimer);
  setHub({ notice: { text, tone } });
  noticeTimer = setTimeout(() => setHub({ notice: null }), NOTICE_TIME);
}
/** Menü veya pencere açılınca çağrılır; dönen işlev kapanınca bir kez çağrılır. */
export function openOverlay(): () => void {
  setHub((s) => ({ overlays: s.overlays + 1 }));
  let open = true;
  return () => {
    if (!open) return;
    open = false;
    setHub((s) => ({ overlays: Math.max(0, s.overlays - 1) }));
  };
}
