import { brightest, closeColor, COLOR } from "../../shared/colors";
import { tx } from "../../shared/i18n";
import { isDict } from "../../shared/parse";
import type { Light } from "../../shared/types";

const between = (v: unknown, min: number, max: number): boolean => typeof v === "number" && v >= min && v <= max;
const badColor = (v: unknown): boolean => v != null && !(typeof v === "string" && COLOR.test(v));
/** Işık ayarının o cihazda geçerli olup olmadığı. */
export function checkLight(v: unknown, now: Light | null | undefined): string | null {
  if (!isDict(v) || !now) return tx("Işık ayarı okunamadı.");
  // Işığını bildirmeyen cihazda henüz seçilmemiş mod boştur; parlaklık yine de değişebilir.
  const unknown = !!now.blind && v.mode == null;
  if (!unknown && (typeof v.mode !== "string" || !now.modes.includes(v.mode))) return tx("Bu cihazda böyle bir ışık modu yok.");
  if (badColor(v.color) || badColor(v.color2)) return tx("Renk #rrggbb biçiminde olmalı.");
  if (v.brightness != null) {
    if (!between(v.brightness, 0, 100)) return tx("Parlaklık 0 ile 100 arasında olmalı.");
    // Başka programla ayarlanmış ara değer (%78) yerinde kalabilir: yoksa renk ve mod da değiştirilemezdi.
    if (now.brightnessLevels && v.brightness !== now.brightness && !now.brightnessLevels.some((n) => n === v.brightness)) return tx("Parlaklık şu değerlerden biri olmalı: {0}.", now.brightnessLevels.join(", "));
  }
  return null;
}
/** Yedekteki ara parlaklık cihazın en yakın kademesine oturtulur. */
export function fitLight<T extends Light>(v: T, now: Light | null | undefined): T {
  const levels = now?.brightnessLevels;
  const level = v.brightness;
  if (!levels?.length || level == null || level === now?.brightness || levels.includes(level)) return v;
  return { ...v, brightness: levels.reduce((a, b) => (Math.abs(b - level) < Math.abs(a - level) ? b : a)) };
}
export const isOff = (mode: string | null | undefined): boolean => mode === "Kapalı" || mode === "Off";

/** Işıkta yalnızca o modda anlamı olan alanlar karşılaştırılır. */
export function sameLight(asked: Light, got: Light): boolean {
  // Parlaklığı sıfırlanan ışığı bazı cihazlar "kapalı" diye bildirir.
  if (asked.brightness === 0 && isOff(got.mode)) return true;
  if (asked.mode !== got.mode) return false;
  if (isOff(asked.mode)) return true;
  const inMode = (modes: readonly string[] | undefined): boolean => !modes || modes.includes(asked.mode ?? "");
  const color = got.hueOnly && asked.color ? brightest(asked.color) : asked.color;
  if (asked.brightness != null && got.brightness != null && inMode(asked.brightnessModes) && Math.abs(asked.brightness - got.brightness) > (got.hueOnly ? 3 : 1)) return false;
  if (color != null && got.color != null && inMode(asked.colorModes) && !closeColor(color, got.color, got.colorTolerance ?? 0)) return false;
  if (asked.color2 != null && got.color2 != null && asked.dualColorModes?.includes(asked.mode ?? "") && asked.color2.toLowerCase() !== got.color2.toLowerCase()) return false;
  return !(asked.speed != null && got.speed != null && inMode(asked.speedModes) && Math.abs(asked.speed - got.speed) > (got.hueOnly ? 8 : 0));
}
/** Klavyenin kendi sınırı hata değildir: ne yaptığı düz bir cümleyle söylenir. */
export function explainLight(asked: Light, got: Light): string | null {
  if (asked.mode && !got.modes.includes(asked.mode)) return tx("Bu klavyede {0} ışık modu var, liste buna göre düzeltildi.", got.modes.length - 1);
  if (got.brightness != null && asked.brightness != null && sameLight({ ...asked, brightness: got.brightness }, got)) return tx("Klavye parlaklığı %{0} olarak ayarladı.", got.brightness);
  return null;
}
