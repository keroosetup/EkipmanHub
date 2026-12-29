import type { FileKind } from "../shared/api";
import { call } from "./desktop";
import { parseProfile, profileFileName, type Profile } from "./profiles";

/** Kullanıcı vazgeçtiyse false; kaydedilemezse nedeni söyleyen bir hata fırlatır. */
export const saveText = (name: string, text: string, kind: FileKind): Promise<boolean> => call("file:save", name, text, kind);
export const exportProfile = (p: Profile): Promise<boolean> => saveText(profileFileName(p), JSON.stringify(p, null, 2), "json");
export async function importProfile(): Promise<Profile | null> {
  const text = await call("file:open");
  return text === null ? null : parseProfile(text);
}
