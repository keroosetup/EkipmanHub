import { modelKey } from "../shared/fingerprint";
import { usbKey } from "../shared/hex";
import { isDict } from "../shared/parse";
import { saved } from "../state/storage";

/*
 * SteelSeries mouse'ları, Razer klavyeler ve AJAZZ AK820 Pro ışığını, HyperX Pulsefire Haste Hz'ini geri bildirmez. Sürücü kitaplığı son yazdığını yalnızca bağlantı
 * boyunca tutar: cihaz çıkarılıp takılınca varsayılan değerleri gösterir, sonraki DPI yazışında öteki kademeleri de varsayılana
 * çevirirdi. Bu yüzden son yazılanlar modele göre bu bilgisayarda saklanır.
 */
type Model = { vendorId: number; productId: number; productName?: string } | undefined;
export interface LastWritten {
  get(): Record<string, unknown>;
  set(values: Record<string, unknown>): void;
}
export function lastWritten(device: Model): LastWritten {
  const id = device ? modelKey(device) : "";
  return {
    get: () => saved.lastWritten.get()[id] ?? {},
    set: (values) => void saved.lastWritten.set({ ...saved.lastWritten.get(), [id]: { ...saved.lastWritten.get()[id], ...values } }),
  };
}

const STEELSERIES = 0x1038;
/** AJAZZ AK820 Pro: ışığı yazılıyor, geri okunmuyor. */
const AK820 = new Set(["0c45:8009", "0c45:800a", "0c45:fdfd", "0c45:fefe"]);
/** Sürücünün son yazılanları tuttuğu alanlar. Dinleyici, sıra ve bağlantı durumu gibi alanlara dokunulmaz. */
const FIELDS = ["lastWritten", "pollingRateHz", "dpiStages", "activeDpiStage", "presetDpi", "sleepTimerMinutes", "dimTimerSeconds", "reactiveColor", "buttons", "zones"];
const fieldsOf = (d: Model): readonly string[] => (d?.vendorId === STEELSERIES ? FIELDS : d && AK820.has(usbKey(d)) ? ["lighting"] : []);
const kindOf = (x: unknown): string => (Array.isArray(x) ? `list${x.length}` : x instanceof Map ? "map" : typeof x);
/** Biçimi sürücünün beklediğinden farklı olan kayıt kullanılmaz. */
function fits(now: unknown, old: unknown): boolean {
  if (now instanceof Map) return Array.isArray(old) && old.every((x) => Array.isArray(x) && now.has(x[0]));
  return now === null || old === null || kindOf(now) === kindOf(old);
}
/** Ayarını geri bildirmeyen cihazın sürücüsüne son yazılanları hatırlatır; dönen iş her yazmadan sonra çağrılır. */
export function remember(raw: object, device: Model): (() => void) | null {
  const fields = fieldsOf(device);
  if (!fields.length) return null;
  const own = raw as Record<string, unknown>;
  const memory = lastWritten(device);
  const old = memory.get().fields;
  if (isDict(old)) {
    for (const key of fields) {
      const now = own[key];
      if (!(key in own) || !(key in old) || !fits(now, old[key])) continue;
      if (now instanceof Map) for (const [k, v] of old[key] as [unknown, unknown][]) now.set(k, v);
      else if (isDict(now) && isDict(old[key])) Object.assign(now, old[key]);
      else own[key] = old[key];
    }
  }
  return () => memory.set({ fields: Object.fromEntries(fields.filter((key) => key in own).map((key) => [key, own[key] instanceof Map ? [...own[key]] : own[key]])) });
}
