import { useEffect, useMemo, useRef, useState } from "react";
import { tx } from "../core/dil";
import { problemReport } from "../core/print";
import { troubles } from "../core/log";
import { allDevices, notify, saveText, useHub } from "../core/store";

/** Raporu panoya kopyalar; gönderen her zaman kullanıcının kendisidir. */
export function CopyReport({ report }: { report: string }) {
  const copy = async () => { try { await navigator.clipboard.writeText(report); notify(tx("Rapor kopyalandı.")); } catch { notify(tx("Kopyalanamadı. Dosya olarak kaydet."), "bad"); } };
  const send = async () => { if (!(await window.uph?.report(report).catch(() => false))) notify(tx("Gönderme sayfası açılmadı. Raporu kopyala."), "bad"); };
  return <div className="mt-4 flex flex-wrap gap-3"><button type="button" className="cap cap-main" onClick={() => void send()}>{tx("Gönder")}</button><button type="button" className="cap" onClick={() => void copy()}>{tx("Raporu kopyala")}</button><button type="button" className="cap" onClick={() => void saveText(tx("cihaz raporu.txt"), report)}>{tx("Dosya olarak kaydet")}</button></div>;
}
const KINDS = [tx("Cihaz çalışmıyor"), tx("Ayar kaydolmuyor"), tx("Ses veya mikrofon"), tx("Görünüm veya yazı"), tx("Açılma ve güncelleme"), tx("Başka")];
export function ProblemDialog({ close }: { close(): void }) {
  const box = useRef<HTMLDialogElement>(null), s = useHub(), [kind, setKind] = useState(KINDS[0]!), [text, setText] = useState("");
  useEffect(() => { box.current?.showModal(); }, []);
  const at = useMemo(() => Date.now(), []);
  const report = problemReport({ at, version: s.version, store: s.fromStore, kind, text, devices: allDevices({ ...s, showDemo: false }), errors: troubles(), failing: new Set(Object.entries(s.sessions).filter(([, x]) => x.error).map(([id]) => id)) });
  return (
    <dialog ref={box} onClose={close} onClick={(e) => { if (e.target === box.current) box.current?.close(); }} className="m-auto max-h-[86vh] w-[720px] max-w-[92vw] overflow-y-auto rounded-xl border border-line bg-desk p-6 text-legend backdrop:bg-black/60">
      <div className="mb-4 flex items-center gap-4"><h2 className="flex-1 text-xl font-semibold">{tx("Sorun bildir")}</h2><button type="button" className="cap" onClick={() => box.current?.close()}>{tx("Kapat")}</button></div>
      <div role="group" aria-label={tx("Sorunun türü")} className="flex flex-wrap gap-2">{KINDS.map((k) => <button key={k} type="button" aria-pressed={k === kind} className={`cap ${k === kind ? "cap-main" : ""}`} onClick={() => setKind(k)}>{k}</button>)}</div>
      <textarea className="field mt-4 h-28 w-full resize-y" maxLength={1500} placeholder={tx("Ne yaptın, ne oldu? Kısaca yaz.")} aria-label={tx("Ne yaptın, ne oldu? Kısaca yaz.")} value={text} onChange={(e) => setText(e.target.value)} />
      <p className="mt-3 max-w-[70ch] text-dim">{tx("Gönder'e basınca rapor dolu halde açılır, son kez onaylarsın. Kendiliğinden hiçbir şey gitmez. İçinde takılı cihazların adı ve son hatalar var, seri numarası yok.")}</p>
      <CopyReport report={report} />
      <pre className="mt-4 max-h-52 overflow-y-auto whitespace-pre-wrap break-all rounded-lg bg-tray p-4 text-[13px] select-text">{report}</pre>
    </dialog>
  );
}
