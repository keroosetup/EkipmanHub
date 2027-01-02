import { asFlag, asNumber, asText, isDict, listOf, mapOf, oneOf, parseJson, type Dict, type Parser } from "../shared/parse";
import { asProduct, type Product } from "../shared/products";
import type { Trouble } from "../shared/reports";
import type { Category, Macro, MacroEvent } from "../shared/types";
import { COLOR } from "../shared/colors";
import { EFFECTS, MIN_FAN, MODES, PLAIN_LIGHT, PORTS, type LightPlan, type PortLight } from "../lights/umbra";
import { asKnown } from "./known";
import { asProfile } from "./profiles";

/**
 * Bu bilgisayarda saklanan her şey. Her kayıt okunurken denetlenir: bozuk veya eski biçimli bir kayıt
 * ekranı düşürmez, yalnızca o kayıt boş sayılır. Anahtar adları eski sürümlerle aynıdır.
 */
export interface Slot<T> {
  readonly key: string;
  get(): T;
  /** Yer kalmadıysa veya depolama kapalıysa false. */
  set(value: T): boolean;
}
function slot<T>(key: string, empty: T, parse: Parser<T>): Slot<T> {
  return {
    key,
    get() {
      if (typeof localStorage === "undefined") return empty;
      try {
        return parse(parseJson(localStorage.getItem(key))) ?? empty;
      } catch {
        return empty;
      }
    },
    set(value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
  };
}

const asCategory: Parser<Category> = oneOf("mouse", "keyboard", "audio", "mic", "gamepad", "accessory", "display", "mousepad");
/** Kullanıcının "bu aslında şu ürün" cevabı. */
export interface CustomDevice {
  vendorId: number;
  productId: number;
  name: string;
  brandId: string | null;
  category: Category;
  /** Cevabın verildiği cihazın parmak izi: aynı numaralı başka ürüne uygulanmaz. */
  print?: string;
  /** Cihazın bildirdiği üretici: aynı adı kullanan iki marka karışmaz. */
  maker?: string;
  photo?: Product;
}
const asCustom: Parser<CustomDevice> = (x) => {
  if (!isDict(x)) return undefined;
  const vendorId = asNumber(x.vendorId);
  const productId = asNumber(x.productId);
  const name = asText(x.name);
  const category = asCategory(x.category);
  const print = asText(x.print);
  const maker = asText(x.maker);
  const photo = asProduct(x.photo);
  if (vendorId === undefined || productId === undefined || !name || !category) return undefined;
  return { vendorId, productId, name, brandId: asText(x.brandId) ?? null, category, ...(print === undefined ? {} : { print }), ...(maker === undefined ? {} : { maker }), ...(photo ? { photo } : {}) };
};
const asMacroEvent: Parser<MacroEvent> = (x) => {
  if (!isDict(x)) return undefined;
  const type = oneOf("down", "up")(x.type);
  const key = asText(x.key);
  return type && key !== undefined ? { type, key, delayMs: Math.max(0, asNumber(x.delayMs) ?? 0) } : undefined;
};
const asMacro: Parser<Macro> = (x) => {
  if (!isDict(x)) return undefined;
  const id = asText(x.id);
  const events = listOf(asMacroEvent)(x.events);
  return id && events ? { id, name: asText(x.name) ?? "", events } : undefined;
};
const asTrouble: Parser<Trouble> = (x) => {
  if (!isDict(x)) return undefined;
  const text = asText(x.text);
  return text === undefined ? undefined : { at: asNumber(x.at) ?? 0, text, n: asNumber(x.n) ?? 1 };
};
const asGains: Parser<{ gains: number[] }> = (x) => {
  const gains = isDict(x) ? listOf(asNumber)(x.gains) : undefined;
  return gains ? { gains } : undefined;
};
export type AutoMode = "off" | "game" | "film" | "music";
export interface AutoRule {
  app: string;
  name: string;
  mode: AutoMode;
}
export interface AutoSettings {
  on: boolean;
  rules: AutoRule[];
}
const asRule: Parser<AutoRule> = (x) => {
  if (!isDict(x)) return undefined;
  const app = asText(x.app);
  const name = asText(x.name);
  const mode = oneOf("off", "game", "film", "music")(x.mode);
  return app !== undefined && name !== undefined && mode ? { app, name, mode } : undefined;
};
const asPortLight: Parser<PortLight> = (x) => {
  const effect = isDict(x) ? oneOf(...EFFECTS)(x.effect) : undefined;
  if (!isDict(x) || !effect) return undefined;
  const within = (v: unknown, min: number, max: number, empty: number): number => Math.min(max, Math.max(min, asNumber(v) ?? empty));
  return { effect, color: typeof x.color === "string" && COLOR.test(x.color) ? x.color : PLAIN_LIGHT.color, brightness: within(x.brightness, 1, 100, PLAIN_LIGHT.brightness), speed: within(x.speed, 10, 200, PLAIN_LIGHT.speed), reverse: x.reverse === true };
};
const asColorList: Parser<string[]> = (x) => listOf((c) => (typeof c === "string" && COLOR.test(c) ? c.toLowerCase() : undefined))(x)?.slice(0, 5);

export type Theme = "light" | "dark" | "system";
export const saved = {
  demo: slot("uph.demo", true, asFlag),
  custom: slot<CustomDevice[]>("uph.custom", [], listOf(asCustom)),
  /** Kullanıcının "bu aslında mouse" düzeltmesi. */
  kinds: slot<Record<string, "mouse" | "keyboard">>("uph.kinds", {}, mapOf(oneOf("mouse", "keyboard"))),
  picks: slot<Record<string, Product>>("uph.picks", {}, mapOf(asProduct)),
  colors: slot<Record<string, string>>("uph.colors", {}, mapOf(asText)),
  hidden: slot<string[]>("uph.hidden", [], listOf(asText)),
  showUnknown: slot("uph.unknown", false, asFlag),
  known: slot("uph.known", [], listOf(asKnown)),
  batteryAlert: slot("uph.pil", true, asFlag),
  photos: slot<Record<string, string>>("uph.photos", {}, mapOf(asText)),
  profiles: slot("uph.profiles", [], listOf(asProfile)),
  macros: slot<Macro[]>("uph.macros", [], listOf(asMacro)),
  version: slot("uph.version", "", asText),
  theme: slot<Theme>("uph.tema", "dark", oneOf("light", "dark", "system")),
  /** Kasa parçalarının ışığı. */
  caseLight: slot<{ mode: "own" | "still" | "breathe" | "cycle" | "off"; color: string; brightness: number }>("uph.kasa", { mode: "own", color: "#ffffff", brightness: 100 }, (x) => {
    const mode = isDict(x) ? oneOf("own", "still", "breathe", "cycle", "off")(x.mode) : undefined;
    if (!isDict(x) || !mode) return undefined;
    return { mode, color: typeof x.color === "string" && COLOR.test(x.color) ? x.color : "#ffffff", brightness: Math.min(100, Math.max(5, asNumber(x.brightness) ?? 100)) };
  }),
  /** AsiaHorse Umbra hub'ın portları ve fan hızı. */
  umbra: slot<LightPlan & { fan?: number | "board" }>("uph.umbra", { on: true, mode: null, sync: PLAIN_LIGHT, merge: PLAIN_LIGHT, ports: Array.from({ length: PORTS }, () => PLAIN_LIGHT) }, (x) => {
    if (!isDict(x)) return undefined;
    // 2.1.11 yalnızca portları "lights" adıyla saklıyordu.
    const list = listOf(asPortLight)(x.ports ?? x.lights);
    const ports = list?.length === PORTS ? list : null;
    const fan = x.fan === "board" ? "board" : asNumber(x.fan);
    return { 
      on: x.on !== false,
      mode: oneOf(...MODES)(x.mode) ?? (ports && x.lights ? "ports" : null),
      sync: asPortLight(x.sync) ?? ports?.[0] ?? PLAIN_LIGHT,
      merge: asPortLight(x.merge) ?? ports?.[0] ?? PLAIN_LIGHT,
      ports: ports ?? Array.from({ length: PORTS }, () => PLAIN_LIGHT),
       ...(fan === undefined ? {} : { fan: fan === "board" ? fan : Math.min(100, Math.max(MIN_FAN, fan)) }) };
  }),
  /** Arka plan fotoğrafının belirginliği, yüzde. */
  backdrop: slot("uph.arkaplan", 45, (x) => {
    const n = asNumber(x);
    return n === undefined ? undefined : Math.min(100, Math.max(10, n));
  }),
  eq: slot<Record<string, { gains: number[] }>>("uph.eq", {}, mapOf(asGains)),
  /** Konuşmadığında kısılacak mikrofonun Windows'taki adı. */
  gate: slot<string | null>("uph.gate", null, asText),
  auto: slot<AutoSettings>("uph.auto", { on: false, rules: [] }, (x) => (isDict(x) ? { on: x.on === true, rules: listOf(asRule)(x.rules) ?? [] } : undefined)),
  /** Klavyenin gerçekte kaç ışık modu olduğu: "üretici:ürün" → en büyük mod. */
  modeLimits: slot<Record<string, number>>("uph.modlar", {}, mapOf(asNumber)),
  /** Ayarını geri bildirmeyen cihazlara en son yazılanlar: model → değerler. */
  lastWritten: slot<Record<string, Dict>>("uph.sonyazilan", {}, mapOf((x) => (isDict(x) ? x : undefined))),
  troubles: slot<Trouble[]>("uph.hatalar", [], listOf(asTrouble)),
  /** Hiçbir fotoğrafı temiz çıkmayan ürünler ve ne zaman denendikleri. */
  hopeless: slot<Record<string, number>>("uph.fotosuz", {}, mapOf(asNumber)),
  lastColors: slot<string[]>("uph.lastcolors", [], asColorList),
};
