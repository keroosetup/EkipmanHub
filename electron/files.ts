import { dialog, type BrowserWindow } from "electron";
import { readFile, stat, writeFile } from "node:fs/promises";
import type { FileKind } from "../src/shared/api";
import { PlainError } from "../src/shared/errors";
import { tx } from "../src/shared/i18n";

const FILTER: Record<FileKind, () => { name: string; extensions: string[] }> = {
  json: () => ({ name: "JSON", extensions: ["json"] }),
  txt: () => ({ name: tx("Metin dosyası"), extensions: ["txt"] }),
};
const MAX_PROFILE = 2_000_000;

/** Kullanıcı vazgeçtiyse false. */
export async function saveFile(window: BrowserWindow | null, name: string, text: string, kind: FileKind): Promise<boolean> {
  if (!window) return false;
  const { canceled, filePath } = await dialog.showSaveDialog(window, { defaultPath: name, filters: [FILTER[kind]()] });
  if (canceled || !filePath) return false;
  try {
    await writeFile(filePath, text, "utf8");
  } catch (cause) {
    throw new PlainError(tx("Dosya kaydedilemedi. Başka bir klasör dene."), { cause });
  }
  return true;
}
/** Profil dosyasının içeriği; kullanıcı vazgeçtiyse null. */
export async function openFile(window: BrowserWindow | null): Promise<string | null> {
  if (!window) return null;
  const { canceled, filePaths } = await dialog.showOpenDialog(window, { properties: ["openFile"], filters: [FILTER.json()] });
  const [file] = filePaths;
  if (canceled || !file) return null;
  try {
    if ((await stat(file)).size <= MAX_PROFILE) return await readFile(file, "utf8");
  } catch (cause) {
    throw new PlainError(tx("Dosya okunamadı."), { cause });
  }
  throw new PlainError(tx("Dosya bir profil için fazla büyük."));
}
