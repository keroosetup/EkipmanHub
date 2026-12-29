import { useState } from "react";
import { errorText } from "../../shared/errors";
import { lang, tx } from "../../shared/i18n";
import type { Device } from "../../shared/types";
import { saveProfiles } from "../../state/choices";
import { exportProfile, importProfile } from "../../state/files";
import { getHub, notify, useHub, type LiveSession } from "../../state/hub";
import { profileFits, type Profile } from "../../state/profiles";
import { applyProfile, snapshot } from "../../state/sessions";
import { Row } from "../parts/basic";

const FIRST_NAME = tx("FPS Rekabetçi");
const NAMES = [FIRST_NAME, tx("Günlük Kullanım"), tx("MOBA / Makro")];
export function ProfilePanel({ device, session }: { device: Device; session: LiveSession }) {
  const all = useHub((s) => s.profiles);
  const [name, setName] = useState(FIRST_NAME);
  const [busy, setBusy] = useState(false);
  const mine = all.filter((p) => profileFits(p, device));
  const { original } = session;

  const run = async (p: Profile): Promise<void> => {
    setBusy(true);
    try {
      const { done, failed } = await applyProfile(device.id, p);
      if (failed.length) notify(tx("Yazılamayan ayarlar: {0}", failed.join(", ")), "bad");
      else notify(tx('"{0}" yüklendi, {1} ayar doğrulandı.', p.name, done));
    } catch (e) {
      notify(errorText(e), "bad");
    } finally {
      setBusy(false);
    }
  };
  const send = async (p: Profile): Promise<void> => {
    try {
      if (await exportProfile(p)) notify(tx("Profil dosyaya kaydedildi."));
    } catch {
      notify(tx("Dosya kaydedilemedi. Başka bir klasör dene."), "bad");
    }
  };
  const keep = (p: Profile, text: string): void => {
    if (saveProfiles([...getHub().profiles, p])) notify(text);
    else notify(tx("Bu bilgisayarda yer kalmadığı için profil kalıcı kaydedilemedi. Dosyaya aktar."), "bad");
  };
  const take = async (): Promise<void> => {
    try {
      const p = await importProfile();
      if (!p) return;
      if (profileFits(p, device)) keep(p, tx('"{0}" eklendi. Cihaza yazmak için "Cihaza yaz"a bas.', p.name));
      else notify(tx('Bu profil "{0}" için. Başka modele uygulanmaz.', p.device.name), "bad");
    } catch (e) {
      notify(errorText(e), "bad");
    }
  };
  const save = (): void => {
    const p = snapshot(device.id, name.trim());
    if (p) keep(p, tx('"{0}" kaydedildi.', p.name));
    else notify(tx("Cihaz bağlı değil."), "bad");
  };
  return (
    <>
      <Row label={tx("Şu anki ayarları kaydet")} help={tx("Profil bu bilgisayarda saklanır. Müşteriye vermek veya yedeklemek için dosyaya aktar.")}>
        <div className="flex flex-wrap gap-3 pb-1">
          <input className="field w-56" list="profile-names" aria-label={tx("Profil adı")} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <datalist id="profile-names">
            {NAMES.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <button type="button" className="cap cap-main" disabled={!name.trim()} onClick={save}>
            {tx("Kaydet")}
          </button>
          <button type="button" className="cap" onClick={() => void take()}>
            {tx("Dosyadan al")}
          </button>
        </div>
      </Row>
      {original && (
        <Row label={tx("Bağlandığı andaki ayarlar")} help={tx("Program cihazı açtığında okudu. Bir şey ters giderse buna dön.")}>
          <div className="flex gap-3 pb-1">
            <button type="button" className="cap" disabled={busy} onClick={() => void run(original)}>
              {tx("İlk haline döndür")}
            </button>
            <button type="button" className="cap" onClick={() => void send(original)}>
              {tx("Dosyaya aktar")}
            </button>
          </div>
        </Row>
      )}
      {mine.map((p) => (
        <Row key={p.id} label={p.name} help={new Date(p.createdAt).toLocaleString(lang())}>
          <div className="flex gap-3 pb-1">
            <button type="button" className="cap" disabled={busy} onClick={() => void run(p)}>
              {tx("Cihaza yaz")}
            </button>
            <button type="button" className="cap" onClick={() => void send(p)}>
              {tx("Dosyaya aktar")}
            </button>
            <button type="button" className="cursor-pointer px-2 text-dim hover:text-red" onClick={() => saveProfiles(all.filter((x) => x.id !== p.id))}>
              {tx("Sil")}
            </button>
          </div>
        </Row>
      ))}
      {!mine.length && <p className="py-4 text-dim">{tx("Bu cihaz için kayıtlı profil yok.")}</p>}
    </>
  );
}
