import { tx } from "../core/dil";
import { useState } from "react";
import { MODES } from "../core/audio";
import { appKey, matchApp, type AutoMode, type Rule } from "../core/auto";
import { setAutoRules, useAuto, useSound } from "../core/engine";
import { OnOff, Row } from "./parts";

/** Oyun, film veya müzik programı öne gelince ses modunu kendiliğinden değiştirir. */
export function AutoMode() {
  const on = useAuto((s) => s.on), rules = useAuto((s) => s.rules), auto = useSound((s) => s.auto), [apps, setApps] = useState<{ app: string; title: string }[] | null>(null), [loading, setLoading] = useState(false);
  const put = (r: Rule) => setAutoRules({ rules: [...rules.filter((x) => appKey(x.app) !== appKey(r.app)), r] }), drop = (app: string) => setAutoRules({ rules: rules.filter((x) => x.app !== app) });
  const find = async () => { setLoading(true); const list = await window.uph?.openApps().catch(() => []) ?? []; setLoading(false); setApps(list.filter((a, i) => appKey(a.app) !== "ekipmanhub" && list.findIndex((b) => b.app === a.app) === i)); };
  const pick = (value: AutoMode, set: (m: AutoMode) => void, label: string) => <select className="field" aria-label={label} value={value} onChange={(e) => set(e.target.value as AutoMode)}>{MODES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>;
  return (
    <Row label={tx("Programa göre değişsin")} help={tx("Oyun açınca Oyun, film açınca Film modu kendiliğinden gelir. Programdan çıkınca kendi seçtiğin moda döner.")}>
      <OnOff label={tx("Programa göre değişsin")} value={on} onPick={(v) => setAutoRules({ on: v })} />
      {on && <div className="mt-1 w-full max-w-[620px]">
        <p role="status" className="text-dim">{auto ? tx("{0} açık: {1}", auto.name, MODES.find((m) => m.id === auto.mode)!.name) : tx("Bilinen oyunlar, video oynatıcılar ve müzik programları hazır tanınır. Listede olmayanı aşağıdan ekle.")}</p>
        {rules.length > 0 && <ul className="mt-3 border-t border-line/60">{rules.map((r) => <li key={r.app} className="flex items-center gap-3 border-b border-line/60 py-2"><span className="min-w-0 flex-1 truncate">{r.name}</span>{pick(r.mode, (mode) => put({ ...r, mode }), tx("{0} için ses modu", r.name))}<button type="button" className="cap" aria-label={tx("{0} kuralını sil", r.name)} onClick={() => drop(r.app)}>{tx("Sil")}</button></li>)}</ul>}
        {apps ? <div className="mt-3 rounded-lg bg-tray p-4"><p className="text-dim">{apps.length ? tx("Şu an açık olan programlar. Eklemek istediğine bas.") : tx("Açık program bulunamadı. Oyunu veya programı açıp yeniden dene.")}</p>
          <ul className="mt-2 max-h-64 overflow-y-auto">{apps.map((a) => { const known = matchApp(a.app, rules); return <li key={a.app}><button type="button" className="flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-cap" onClick={() => { if (!rules.some((r) => appKey(r.app) === appKey(a.app))) put({ app: a.app, name: known?.name ?? a.title.slice(0, 60), mode: known?.mode ?? "game" }); setApps(null); }}><span className="min-w-0 flex-1 truncate">{a.title}</span><span className="shrink-0 text-[13px] text-dim">{known ? MODES.find((m) => m.id === known.mode)!.name : a.app}</span></button></li>; })}</ul>
          <div className="mt-3 flex gap-3"><button type="button" className="cap" disabled={loading} onClick={() => void find()}>{tx("Yenile")}</button><button type="button" className="cap" onClick={() => setApps(null)}>{tx("Vazgeç")}</button></div></div>
          : <button type="button" className="cap mt-3" disabled={loading} onClick={() => void find()}>{loading ? tx("Bakılıyor…") : tx("Program ekle")}</button>}
      </div>}
    </Row>
  );
}
