import type { ReactNode } from "react";
import { pct, tx } from "../../shared/i18n";
import type { Outcome } from "../../state/hub";

const RESULT_TONE = { busy: "text-dim", verified: "text-teal", mismatch: "text-amber", error: "text-red" } as const;
function resultText(o: Outcome): string {
  if (o.state === "busy") return tx("Yazılıyor…");
  if (o.state === "error") return o.message;
  if (o.state === "mismatch") return o.note ?? tx("Cihaz bu değeri kabul etmedi ({0})", o.got);
  return o.blind ? tx("Yazıldı. Bu cihaz ayarını geri bildirmediği için sonucu gözünle kontrol et.") : tx("Yazıldı, cihazdan okunup doğrulandı");
}
/** Bir ayarın son yazılışının sonucu. */
export function Result({ o }: { o?: Outcome | undefined }) {
  if (!o) return null;
  const tone = o.state === "mismatch" && o.note ? "text-dim" : RESULT_TONE[o.state];
  return (
    <p role="status" className={`text-[13px] ${tone}`}>
      {resultText(o)}
    </p>
  );
}

export interface RowProps {
  label: string;
  help?: ReactNode;
  outcome?: Outcome | undefined;
  /** Bu cihazda böyle bir ayar yok: satır hiç görünmez. */
  off?: boolean;
  children?: ReactNode;
}
export function Row({ label, help, outcome, off, children }: RowProps) {
  if (off) return null;
  return (
    <div className="grid grid-cols-[minmax(220px,340px)_1fr] gap-x-10 gap-y-2 border-b border-line/60 py-4">
      <div>
        <h3 className="font-semibold">{label}</h3>
        {help && <p className="mt-0.5 text-[13px] text-dim">{help}</p>}
      </div>
      <div className="flex min-w-0 flex-col items-start justify-center gap-2">
        {children}
        <Result o={outcome} />
      </div>
    </div>
  );
}

export interface Option<T> {
  value: T;
  label: string;
}
interface CapsProps<T> {
  label: string;
  options: readonly Option<T>[];
  value: T | null | undefined;
  onPick(value: T): void;
  disabled?: boolean;
}
/** Yan yana tuş kapakları: içlerinden biri seçilir. */
export function Caps<T extends string | number>({ label, options, value, onPick, disabled }: CapsProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2 pb-1">
      {options.map((o) => (
        <button key={o.value} type="button" className="cap" disabled={disabled} aria-pressed={o.value === value} onClick={() => onPick(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
const ON_OFF: readonly Option<"on" | "off">[] = [
  { value: "on", label: tx("Açık") },
  { value: "off", label: tx("Kapalı") },
];
export function OnOff({ label, value, onPick }: { label: string; value: boolean | null | undefined; onPick(value: boolean): void }) {
  return <Caps label={label} options={ON_OFF} value={value == null ? null : value ? "on" : "off"} onPick={(v) => onPick(v === "on")} />;
}
export const Demo = () => <span className="rounded bg-amber px-1.5 text-[12px] font-semibold text-desk">{tx("Demo")}</span>;
export const Big = ({ label, value }: { label: string; value: string }) => (
  <div>
    <p className="text-dim">{label}</p>
    <p className="text-3xl font-semibold">{value}</p>
  </div>
);
/** Solunda kısa adı olan satır: "Parlaklık …" */
export function Labelled({ label, narrow = "w-20", top, children }: { label: string; narrow?: string; top?: boolean; children: ReactNode }) {
  return (
    <div className={`flex w-full gap-3 ${top ? "items-start" : "items-center"}`}>
      <span className={`${narrow} shrink-0 text-dim`}>{label}</span>
      {children}
    </div>
  );
}
export { pct };
