import { useState } from "react";
import type { OpenApp } from "../../shared/api";
import { tx } from "../../shared/i18n";
import { appKey, matchApp } from "../../sound/auto";
import { setAutoRules } from "../../sound/engine";
import { MODES, type ModeId } from "../../sound/modes";
import { useAuto, useSound } from "../../sound/store";
import { tryCall } from "../../state/desktop";
import type { AutoRule } from "../../state/storage";
import { OnOff, Row } from "../parts/basic";

const modeName = (id: ModeId): string => MODES.find((m) => m.id === id)?.name ?? "";
const TITLE_LENGTH = 60;
/** Oyun, film veya müzik programı öne gelince ses modunu kendiliğinden değiştirir. */
export function AutoMode() {
  const on = useAuto((s) => s.on);
  const auto = useSound((s) => s.auto);
  return (
    <Row label={tx("Programa göre değişsin")} help={tx("Oyun açınca Oyun, film açınca Film modu kendiliğinden gelir. Programdan çıkınca kendi seçtiğin moda döner.")}>
      <OnOff label={tx("Programa göre değişsin")} value={on} onPick={(v) => setAutoRules({ on: v })} />
      {on && (
        <div className="mt-1 w-full max-w-[620px]">
          <p role="status" className="text-dim">
            {auto ? tx("{0} açık: {1}", auto.name, modeName(auto.mode)) : tx("Bilinen oyunlar, video oynatıcılar ve müzik programları hazır tanınır. Listede olmayanı aşağıdan ekle.")}
          </p>
          <Rules />
        </div>
      )}
    </Row>
  );
}
function Rules() {
  const rules = useAuto((s) => s.rules);
  const [apps, setApps] = useState<readonly OpenApp[] | null>(null);
  const [loading, setLoading] = useState(false);
  const put = (rule: AutoRule): void => setAutoRules({ rules: [...rules.filter((r) => appKey(r.app) !== appKey(rule.app)), rule] });
  const find = async (): Promise<void> => {
    setLoading(true);
    const list = await tryCall("front:apps", []);
    setLoading(false);
    setApps(list.filter((a, i) => appKey(a.app) !== "ekipmanhub" && list.findIndex((b) => b.app === a.app) === i));
  };
  const add = (a: OpenApp): void => {
    const known = matchApp(a.app, rules);
    if (!rules.some((r) => appKey(r.app) === appKey(a.app))) put({ app: a.app, name: known?.name ?? a.title.slice(0, TITLE_LENGTH), mode: known?.mode ?? "game" });
    setApps(null);
  };
  return (
    <>
      {rules.length > 0 && (
        <ul className="mt-3 border-t border-line/60">
          {rules.map((rule) => (
            <li key={rule.app} className="flex items-center gap-3 border-b border-line/60 py-2">
              <span className="min-w-0 flex-1 truncate">{rule.name}</span>
              <select
                className="field"
                aria-label={tx("{0} için ses modu", rule.name)}
                value={rule.mode}
                onChange={(e) => {
                  const mode = MODES.find((m) => m.id === e.target.value)?.id;
                  if (mode) put({ ...rule, mode });
                }}
              >
                {MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <button type="button" className="cap" aria-label={tx("{0} kuralını sil", rule.name)} onClick={() => setAutoRules({ rules: rules.filter((r) => r.app !== rule.app) })}>
                {tx("Sil")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {apps ? (
        <div className="mt-3 rounded-lg bg-tray p-4">
          <p className="text-dim">{apps.length ? tx("Şu an açık olan programlar. Eklemek istediğine bas.") : tx("Açık program bulunamadı. Oyunu veya programı açıp yeniden dene.")}</p>
          <ul className="mt-2 max-h-64 overflow-y-auto">
            {apps.map((a) => {
              const known = matchApp(a.app, rules);
              return (
                <li key={a.app}>
                  <button type="button" className="flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-cap" onClick={() => add(a)}>
                    <span className="min-w-0 flex-1 truncate">{a.title}</span>
                    <span className="shrink-0 text-[13px] text-dim">{known ? modeName(known.mode) : a.app}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex gap-3">
            <button type="button" className="cap" disabled={loading} onClick={() => void find()}>
              {tx("Yenile")}
            </button>
            <button type="button" className="cap" onClick={() => setApps(null)}>
              {tx("Vazgeç")}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="cap mt-3" disabled={loading} onClick={() => void find()}>
          {loading ? tx("Bakılıyor…") : tx("Program ekle")}
        </button>
      )}
    </>
  );
}
