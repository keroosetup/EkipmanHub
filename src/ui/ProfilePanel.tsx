import { useState } from "react";
import { profileFileName, profileFits, type Profile } from "../core/profiles";
import { applyProfile, exportJson, importProfile, notify, saveProfiles, snapshot, useHub, type LiveSession } from "../core/store";
import type { Peripheral } from "../core/types";
import { Row } from "./parts";

const NAMES = ["FPS Rekabetçi", "Günlük Kullanım", "MOBA / Makro"];
export function ProfilePanel({ device, session }: { device: Peripheral; session: LiveSession }) {
  const all = useHub((s) => s.profiles), mine = all.filter((p) => profileFits(p, device));
  const [name, setName] = useState(NAMES[0]!), [busy, setBusy] = useState(false);
  const run = async (p: Profile) => {
    setBusy(true);
    try { const r = await applyProfile(device.id, p); notify(r.failed.length ? `Yazılamayan ayarlar: ${r.failed.join(", ")}` : `"${p.name}" yüklendi, ${r.done} ayar doğrulandı.`, r.failed.length ? "bad" : "ok"); }
    catch (e) { notify((e as Error).message, "bad"); } finally { setBusy(false); }
  };
  const send = async (p: Profile) => { try { if (await exportJson(profileFileName(p), p)) notify("Profil dosyaya kaydedildi."); } catch { notify("Dosya kaydedilemedi. Başka bir klasör dene.", "bad"); } };
  const take = async () => {
    try { const p = await importProfile(); if (!p) return; if (!profileFits(p, device)) return notify(`Bu profil "${p.device.name}" için. Başka modele uygulanmaz.`, "bad"); saveProfiles([...useHub.getState().profiles, p]); notify(`"${p.name}" eklendi. Cihaza yazmak için "Cihaza yaz"a bas.`); }
    catch (e) { notify((e as Error).message, "bad"); }
  };
  return (
    <>
      <Row label="Şu anki ayarları kaydet" help="Profil bu bilgisayarda saklanır. Müşteriye vermek veya yedeklemek için dosyaya aktar.">
        <div className="flex flex-wrap gap-3 pb-1"><input className="field w-56" list="profile-names" aria-label="Profil adı" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /><datalist id="profile-names">{NAMES.map((n) => <option key={n} value={n} />)}</datalist>
          <button type="button" className="cap cap-main" disabled={!name.trim()} onClick={() => { const p = snapshot(device.id, name.trim()); if (p) { saveProfiles([...all, p]); notify(`"${p.name}" kaydedildi.`); } }}>Kaydet</button>
          <button type="button" className="cap" onClick={() => void take()}>Dosyadan al</button></div>
      </Row>
      {session.original && <Row label="Bağlandığı andaki ayarlar" help="Program cihazı açtığında okudu. Bir şey ters giderse buna dön."><div className="flex gap-3 pb-1"><button type="button" className="cap" disabled={busy} onClick={() => void run(session.original!)}>İlk haline döndür</button><button type="button" className="cap" onClick={() => void send(session.original!)}>Dosyaya aktar</button></div></Row>}
      {mine.map((p) => <Row key={p.id} label={p.name} help={new Date(p.createdAt).toLocaleString("tr")}><div className="flex gap-3 pb-1">
        <button type="button" className="cap" disabled={busy} onClick={() => void run(p)}>Cihaza yaz</button><button type="button" className="cap" onClick={() => void send(p)}>Dosyaya aktar</button>
        <button type="button" className="cursor-pointer px-2 text-dim hover:text-red" onClick={() => saveProfiles(all.filter((x) => x.id !== p.id))}>Sil</button></div></Row>)}
      {!mine.length && <p className="py-4 text-dim">Bu cihaz için kayıtlı profil yok.</p>}
    </>
  );
}
