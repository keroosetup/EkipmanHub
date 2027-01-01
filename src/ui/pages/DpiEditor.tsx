import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { tx } from "../../shared/i18n";
import type { DpiStage, MouseState } from "../../shared/types";
import { MOUSE_SETTINGS as S } from "../../state/settings/mouse";
import { OnOff, Row } from "../parts/basic";
import type { MouseTools } from "./MousePage";

const readStages = (s: MouseState): DpiStage[] => S.dpi.read(s)?.stages ?? [];
const signOf = (stages: readonly DpiStage[]): string => JSON.stringify(stages.map((t) => [t.x, t.y, t.color]));

/** DPI tablosu: önce ekranda düzenlenir, "Mouse'a yaz" ile hepsi birden yazılır. */
export function DpiEditor({ s, session, set, can }: MouseTools & { s: MouseState }) {
  const real = readStages(s);
  const realSign = signOf(real);
  const [stages, setStages] = useState(real);
  const [split, setSplit] = useState(() => !!s.separateAxes && real.some((t) => t.x !== t.y));
  // Cihazdan yeni tablo okunduysa ekrandaki taslak onunla değişir.
  const [known, setKnown] = useState(realSign);
  if (known !== realSign) {
    setKnown(realSign);
    setStages(real);
  }
  const limits = s.dpiLimits;
  if (!limits) return null;
  const canPick = can("activeStage");
  const changed = signOf(stages) !== realSign;
  const problem = S.dpi.check({ stages }, s);
  const original = session.original?.settings.dpi;
  const last = stages.at(-1);
  const edit = (index: number, change: Partial<DpiStage>): void => setStages(stages.map((t, i) => (i === index ? { ...t, ...change } : t)));
  const number = { type: "number", className: "field w-28", min: limits.min, max: limits.max, step: limits.step } as const;
  return (
    <>
      <Row label={tx("DPI kademeleri")} help={tx("{0} ile {1} arasında, {2} adımla. En fazla {3} kademe.", limits.min, limits.max, limits.step, limits.maxStages)} outcome={session.outcomes.dpi}>
        <table className="border-separate border-spacing-x-3 border-spacing-y-2 -ml-3">
          <thead>
            <tr className="text-left text-[13px] text-dim">
              <th className="font-normal">{tx("Aktif")}</th>
              <th className="font-normal">{tx("Renk")}</th>
              <th className="font-normal">{split ? "X" : "DPI"}</th>
              {split && <th className="font-normal">Y</th>}
              <th />
            </tr>
          </thead>
          <tbody>
            {stages.map((stage, i) => (
              <tr key={i}>
                <td>
                  <button type="button" className="cap" aria-label={tx("{0}. kademeyi seç", i + 1)} aria-pressed={s.activeDpiStage === i} disabled={!canPick || changed} onClick={() => void set("activeStage", i)}>
                    {i + 1}
                  </button>
                </td>
                <td>{stage.color && <input type="color" aria-label={tx("{0}. kademe rengi", i + 1)} value={stage.color} onChange={(e) => edit(i, { color: e.target.value })} />}</td>
                <td>
                  <input
                    {...number}
                    aria-label={tx("{0}. kademe DPI", i + 1)}
                    value={Number.isNaN(stage.x) ? "" : stage.x}
                    onChange={(e) => {
                      const x = e.target.valueAsNumber;
                      edit(i, split ? { x } : { x, y: x });
                    }}
                  />
                </td>
                {split && (
                  <td>
                    <input {...number} aria-label={tx("{0}. kademe Y ekseni", i + 1)} value={Number.isNaN(stage.y) ? "" : stage.y} onChange={(e) => edit(i, { y: e.target.valueAsNumber })} />
                  </td>
                )}
                <td>
                  {limits.countEditable && stages.length > 1 && (
                    <button type="button" className="cursor-pointer p-1 text-dim hover:text-red" aria-label={tx("{0}. kademeyi sil", i + 1)} onClick={() => setStages(stages.filter((_, n) => n !== i))}>
                      <Trash2 size={16} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {changed && problem && <p className="text-[13px] text-red">{problem}</p>}
        <div className="flex gap-3 pb-1">
          <button type="button" className="cap cap-main" disabled={!changed || !!problem} onClick={() => void set("dpi", { stages })}>
            {tx("Mouse'a yaz")}
          </button>
          {limits.countEditable && last && (
            <button type="button" className="cap flex items-center gap-1.5" disabled={stages.length >= limits.maxStages} onClick={() => setStages([...stages, { ...last }])}>
              <Plus size={15} />
              {tx("Kademe ekle")}
            </button>
          )}
          {original != null && (
            <button type="button" className="cap" onClick={() => void set("dpi", original)}>
              {tx("İlk haline döndür")}
            </button>
          )}
        </div>
      </Row>
      {s.separateAxes && (
        <Row label={tx("X ve Y ayrı")} help={tx("Yatay ve dikey hareket için farklı DPI.")}>
          <OnOff
            label={tx("X ve Y ayrı")}
            value={split}
            onPick={(on) => {
              setSplit(on);
              if (!on) setStages(stages.map((t) => ({ ...t, y: t.x })));
            }}
          />
        </Row>
      )}
      {canPick && (
        <Row label={tx("Aktif kademe")} outcome={session.outcomes.activeStage}>
          <p>{tx("{0}. kademe, {1} DPI", (s.activeDpiStage ?? 0) + 1, s.dpi)}</p>
        </Row>
      )}
    </>
  );
}
