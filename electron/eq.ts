import { stat, writeFile } from "node:fs/promises";
import path from "node:path";
/** Önceki sürümler ekolayzeri Equalizer APO dosyasına yazıyordu. Artık ses uygulamanın içinde işlenir; eski dosya boşaltılır ki ayar iki kez uygulanmasın. */
export async function clearOldEq(dir: string): Promise<void> { const file = path.join(dir, "uph.txt"); try { if ((await stat(file)).size > 60) await writeFile(file, "# Artik kullanilmiyor.\r\n", "utf8"); } catch { /* hiç kullanılmamış */ } }
