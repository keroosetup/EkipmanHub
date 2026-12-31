import type { Battery } from "./battery";
import type { BasicKey, BasicState } from "./basic";
import type { Lang } from "./i18n";
import type { Product } from "./products";
import type { UpdateState } from "./release";
import type { RawHid } from "./types";

/**
 * Ekran ile Windows tarafı arasındaki bütün konuşma. İki taraf da bu tanımı kullanır: yanlış adla veya yanlış
 * değerle yapılan çağrı derlemede yakalanır. Hata, ham metin yerine her zaman kullanıcıya gösterilebilir bir cümle
 * olarak döner; ham metin (detail) yalnızca bu bilgisayardaki hata kaydına yazılır.
 */
export type Reply<T> = { ok: true; value: T } | { ok: false; message: string; detail?: string };

export interface MicLevel {
  volume: number;
  muted: boolean;
}
export interface OpenApp {
  app: string;
  title: string;
}
export interface PhotoModels {
  net: Uint8Array;
  fine?: Uint8Array;
  wasm: Uint8Array;
}
export interface SiteBox {
  x: number;
  y: number;
  width: number;
  height: number;
  shown: boolean;
}
export interface SiteState {
  key: string;
  state: "loading" | "ready" | "error" | "no-device";
}
export type FileKind = "json" | "txt";
/** Ses modunun sesi kulaklığa ulaşıyor mu: henüz bilinmiyor, ulaşıyor, ulaşmıyor. */
export type SoundFlow = "wait" | "ok" | "lost";
/** Ses modu neden kendiliğinden bitti: sürücü sessizlik veriyor, Windows'ta çıkış değişti, ses yardımcısı kapandı. */
export type SoundEnd = "silent" | "moved" | "lost";
type ThemeName = "light" | "dark" | "system";

/** Cevap beklenen işler. */
export interface Calls {
  "hid:list": () => RawHid[];
  /** Kullanıcı vazgeçtiyse false. */
  "file:save": (name: string, text: string, kind: FileKind) => boolean;
  "file:open": () => string | null;
  "report:open": (text: string) => boolean;
  "products:list": () => Product[];
  "products:image": (url: string, width: number) => string | null;
  "cut:load": () => Record<string, string>;
  "cut:get": (key: string) => string | null;
  /** data verilmezse yalnızca "yeni kullanıldı" diye işaretler. */
  "cut:save": (key: string, data?: string) => void;
  "photo:models": (fine: boolean) => PhotoModels | null;
  "site:open": (key: string, device: { vendorId: number; productId: number }) => boolean;
  "site:download": (key: string) => void;
  /** Ayar sayfasını tarayıcıda açar. */
  "site:browser": (key: string) => void;
  /** Üreticinin kurulu programının adı; yoksa null. */
  "maker:find": (key: string) => string | null;
  "maker:start": (key: string) => boolean;
  "update:info": () => { version: string; now: UpdateState; store: boolean };
  "update:check": () => UpdateState;
  "update:apply": () => void;
  basic: (key?: BasicKey, value?: number) => BasicState | null;
  mic: (name: string, change?: Partial<MicLevel>) => MicLevel | null;
  /** Başladıysa null, başlayamadıysa kullanıcıya gösterilecek neden. */
  "sound:start": (headset: string) => string | null;
  "sound:stop": (restore: boolean) => void;
  "front:watch": (on: boolean) => void;
  "front:apps": () => OpenApp[];
  gate: (mic: string | null) => boolean;
  "gate:cut": (db: number) => number | null;
  login: (on?: boolean) => boolean;
}
/** Cevap beklenmeyen haberler: ekran → Windows tarafı. */
export interface Sends {
  "ui:ready": [];
  theme: [theme: ThemeName];
  battery: [all: Battery[], low: Battery[]];
  "site:place": [box: SiteBox];
  "site:reload": [];
  "site:close": [];
  lang: [lang: Lang];
  reload: [];
}
/** Windows tarafı → ekran. */
export interface Events {
  "hid:changed": RawHid[];
  "products:changed": Product[];
  "update:state": UpdateState;
  "sound:info": SoundFlow;
  /** true: Windows ses modunda sesi kesiyor; false: başka çıkış seçildi. */
  "sound:end": SoundEnd;
  front: string;
  "site:state": SiteState;
}

/** Eksik ad derlemede hata verir: listeler tanımlarla birebir aynı kalır. */
const names =
  <T extends string>() =>
  <const L extends readonly T[]>(list: L & ([T] extends [L[number]] ? unknown : { eksik: Exclude<T, L[number]> })): readonly T[] =>
    list;
export const CALL_NAMES = names<keyof Calls>()([
  "hid:list", "file:save", "file:open", "report:open", "products:list", "products:image", "cut:load", "cut:get", "cut:save", "photo:models", "site:open", "site:download", "site:browser", "maker:find", "maker:start", "update:info",
  "update:check", "update:apply", "basic", "mic", "sound:start", "sound:stop", "front:watch", "front:apps", "gate", "gate:cut", "login",
]);
export const SEND_NAMES = names<keyof Sends>()(["ui:ready", "theme", "battery", "site:place", "site:reload", "site:close", "lang", "reload"]);
export const EVENT_NAMES = names<keyof Events>()(["hid:changed", "products:changed", "update:state", "sound:info", "sound:end", "front", "site:state"]);

/** preload'un ekrana açtığı tek kapı. */
export interface Bridge {
  invoke(channel: string, args: unknown[]): Promise<Reply<unknown>>;
  send(channel: string, args: unknown[]): void;
  on(channel: string, listener: (payload: unknown) => void): () => void;
}
