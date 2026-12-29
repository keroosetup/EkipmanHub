import { stat, writeFile } from "node:fs/promises";
import path from "node:path";

const USED = 60;
/**
 * Önceki sürümler ekolayzeri Equalizer APO dosyasına yazıyordu. Artık ses uygulamanın içinde işlenir;
 * eski dosya boşaltılır ki ayar iki kez uygulanmasın.
 */
export async function clearOldEq(folder: string): Promise<void> {
  const file = path.join(folder, "uph.txt");
  try {
    if ((await stat(file)).size > USED) await writeFile(file, "# Artik kullanilmiyor.\r\n", "utf8");
  } catch {
    // Hiç kullanılmamış.
  }
}
