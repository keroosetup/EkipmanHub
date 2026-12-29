import { useState } from "react";
import { tx } from "../../shared/i18n";
import { problemReport, type Problem } from "../../shared/reports";
import { tryCall } from "../../state/desktop";
import { realDevices } from "../../state/devices";
import { saveText } from "../../state/files";
import { getHub, notify } from "../../state/hub";
import { trouble, troubles } from "../../state/log";
import { Dialog } from "../parts/Dialog";

/** Raporu gönderen her zaman kullanıcının kendisidir: üç düğmeden birine basmadan hiçbir şey çıkmaz. */
export function CopyReport({ report }: { report: string }) {
  const send = async (): Promise<void> => {
    if (!(await tryCall("report:open", false, report))) notify(tx("Gönderme sayfası açılmadı. Raporu kopyala."), "bad");
  };
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(report);
      notify(tx("Rapor kopyalandı."));
    } catch {
      notify(tx("Kopyalanamadı. Dosya olarak kaydet."), "bad");
    }
  };
  const save = async (): Promise<void> => {
    try {
      if (await saveText(tx("cihaz raporu.txt"), report, "txt")) notify(tx("Rapor kaydedildi."));
    } catch (e) {
      trouble("Rapor", e);
      notify(tx("Rapor kaydedilemedi. Başka bir klasör dene."), "bad");
    }
  };
  return (
    <div className="mt-4 flex flex-wrap gap-3">
      <button type="button" className="cap cap-main" onClick={() => void send()}>
        {tx("Gönder")}
      </button>
      <button type="button" className="cap" onClick={() => void copy()}>
        {tx("Raporu kopyala")}
      </button>
      <button type="button" className="cap" onClick={() => void save()}>
        {tx("Dosya olarak kaydet")}
      </button>
    </div>
  );
}

const KINDS = [tx("Cihaz çalışmıyor"), tx("Ayar kaydolmuyor"), tx("Ses veya mikrofon"), tx("Görünüm veya yazı"), tx("Açılma ve güncelleme"), tx("Başka")] as const;
/** Pencere açıldığı andaki durum: yazı yazarken rapor kendiliğinden değişmez. */
function current(): Omit<Problem, "kind" | "text"> {
  const s = getHub();
  const failing = Object.entries(s.sessions).flatMap(([id, x]) => (x?.error ? [id] : []));
  return { at: Date.now(), version: s.version, store: s.fromStore, devices: realDevices(s), errors: troubles(), failing: new Set(failing) };
}
export function ProblemDialog({ close }: { close(): void }) {
  const [now] = useState(current);
  const [kind, setKind] = useState<string>(KINDS[0]);
  const [text, setText] = useState("");
  const report = problemReport({ ...now, kind, text });
  const ask = tx("Ne yaptın, ne oldu? Kısaca yaz.");
  return (
    <Dialog title={tx("Sorun bildir")} close={close}>
      <div role="group" aria-label={tx("Sorunun türü")} className="flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button key={k} type="button" aria-pressed={k === kind} className={`cap ${k === kind ? "cap-main" : ""}`} onClick={() => setKind(k)}>
            {k}
          </button>
        ))}
      </div>
      <textarea className="field mt-4 h-28 w-full resize-y" maxLength={1500} placeholder={ask} aria-label={ask} value={text} onChange={(e) => setText(e.target.value)} />
      <p className="mt-3 max-w-[70ch] text-dim">
        {tx("Gönder'e basınca rapor dolu halde açılır, son kez onaylarsın. Kendiliğinden hiçbir şey gitmez. İçinde takılı cihazların adı ve son hatalar var, seri numarası yok.")}
      </p>
      <CopyReport report={report} />
      <pre className="mt-4 max-h-52 overflow-y-auto whitespace-pre-wrap break-all rounded-lg bg-tray p-4 text-[13px] select-text">{report}</pre>
    </Dialog>
  );
}
