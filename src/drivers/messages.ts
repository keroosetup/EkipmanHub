import { errorText, PlainError } from "../shared/errors";
import { tx } from "../shared/i18n";

/**
 * Sürücü kitaplığı ve Windows hataları İngilizce ve tekniktir ("The mouse kept 500 Hz instead of 1000 Hz.").
 * Ekrana ham çıkmaz; ne olduğu ve ne yapılacağı düz bir cümleyle söylenir. Özgün metin hata listesinde kalır.
 */
const asleep = (): string => tx("Cihaz yanıt vermiyor. Uykudaysa hareket ettir ya da bir tuşa bas, sonra yeniden dene.");
const gone = (): string => tx("Cihazla bağlantı koptu. Çıkarıp yeniden takınca düzelir.");
const locked = (): string => tx("Cihaz açılamadı. Üreticinin programı veya sayfası açıksa kapatıp yeniden dene.");
const RULES: readonly (readonly [RegExp, () => string])[] = [
  [/keep (at least|left).*left[ -]?click|keep left click/i, () => tx("En az bir tuş sol tık olarak kalmalı.")],
  [/close (steelseries|razer|logitech|armoury|icue|g hub)|failed to open|could not open|access (is )?denied|notallowed|blocked|another (app|program|tab)|in use/i, locked],
  [/asleep|out of range\. move|move (it|the mouse)|wake|never became ready|stayed busy/i, asleep],
  [/disconnect|was closed|is closed|\bclosed\b|not open|must be opened|isn't open|reconnect|no longer/i, gone],
  [/busy|in progress|already/i, () => tx("Cihaz şu an meşgul. Birkaç saniye sonra yeniden dene.")],
  [/did(n't| not) (answer|reply|respond)|no (answer|reply|response)|gave no|timed out|without (an )?(answer|reply)|never answered|remained busy|is off\b/i, asleep],
  [/failed to (write|send|receive)|could not (write|send)|write the (feature )?report|receive the feature/i, asleep],
  [/\bkept\b|\bleft\b|\bstayed\b|instead of|\bstill\b|read-?back|verif|mismatch|differ|write failed|did(n't| not) (confirm|accept|acknowledge|apply|keep|save|store|change|persist|switch|take)|reject|refus|not (applied|saved|accepted)/i, () => tx("Cihaz bu değeri kabul etmedi, eski ayarında kaldı.")],
  [/not support|unsupported|isn't supported|not available|aren't available|does not (have|expose)|has no|no (dpi )?stage|unknown|invalid|must be|out of range|outside|between|not a |cannot|can(no|')t|\bsupports?\b|\boffers?\b|\bonly\b|\bchoose\b|\bpick\b|\bat (most|least)\b|exceed|too (large|long|many|big)|\blimit|\bneeds?\b|\btakes\b|\bmust\b|expected|requires?|is not (enabled|a|in)\b|no such/i, () => tx("Bu cihaz bu değeri desteklemiyor.")],
  [/could not (read|identify)|did(n't| not) (return|report)|reported (no|an)|unreadable|unexpected|malformed|checksum|not valid|too short|corrupt/i, () => tx("Cihazın ayarları okunamadı. Çıkarıp yeniden takmayı dene.")],
];
export function explain(e: unknown): string {
  if (e instanceof PlainError) return e.message;
  const text = errorText(e);
  return RULES.find(([pattern]) => pattern.test(text))?.[1]() ?? tx("Cihaz bu işlemi tamamlayamadı. Yeniden dene; sürerse cihazı çıkarıp tak.");
}
