import { useEffect, useState } from "react";
import { BASIC_DEFAULT, type BasicKey, type BasicState } from "../../shared/basic";
import { tx } from "../../shared/i18n";
import { tryCall } from "../../state/desktop";
import { notify } from "../../state/hub";
import { Caps, OnOff, Row, type Option } from "../parts/basic";
import { Slider } from "../parts/Slider";

const KEYS = { mouse: ["speed", "accel", "lines", "double"], keyboard: ["delay", "rate"] } as const satisfies Record<string, readonly BasicKey[]>;
const DELAYS: readonly Option<number>[] = [
  { value: 0, label: tx("Kısa") },
  { value: 1, label: tx("Orta") },
  { value: 2, label: tx("Uzun") },
  { value: 3, label: tx("En uzun") },
];
/** Kendi ayarları da olan cihazın sayfasındaki sekme. */
export const WindowsTab = ({ kind }: { kind: "mouse" | "keyboard" }) => (
  <div className="pt-5">
    <BasicPanel kind={kind} />
  </div>
);
/** Sürücüsü olmayan her klavye ve mouse'ta da çalışan Windows ayarları. Yazılan değer Windows'tan geri okunup gösterilir. */
export function BasicPanel({ kind }: { kind: "mouse" | "keyboard" }) {
  /** undefined: okunuyor, null: okunamadı. */
  const [state, setState] = useState<BasicState | null | undefined>(undefined);
  const [first, setFirst] = useState<BasicState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void tryCall("basic", null).then((now) => {
      if (!live) return;
      setState(now);
      setFirst(now);
    });
    return () => {
      live = false;
    };
  }, []);
  if (state === undefined) return <p className="text-dim">{tx("Windows ayarları okunuyor…")}</p>;
  if (!state) return <p className="text-dim">{tx("Windows ayarları okunamadı. Uygulamayı kapatıp yeniden aç.")}</p>;

  const keys: readonly BasicKey[] = KEYS[kind];
  const write = async (changes: readonly (readonly [BasicKey, number])[]): Promise<void> => {
    setBusy(true);
    let ok = true;
    for (const [key, value] of changes) {
      const now = await tryCall("basic", null, key, value);
      if (now) setState(now);
      ok = now?.[key] === value;
      if (!ok) break;
    }
    setBusy(false);
    if (!ok) notify(tx("Windows bu ayarı kabul etmedi."), "bad");
  };
  const set = (key: BasicKey, value: number): Promise<void> => write([[key, value]]);
  const goBack = (to: BasicState): void => void write(keys.map((key) => [key, to[key]] as const));
  return (
    <section aria-label={tx("Basit ayarlar")}>
      <h2 className="text-lg font-semibold">{tx("Basit ayarlar")}</h2>
      <p className="mt-1 max-w-[70ch] text-dim">
        {kind === "mouse"
          ? tx("Bunlar Windows'un kendi ayarları. Her mouse'ta çalışır ve takılı bütün mouse'ları etkiler.")
          : tx("Bunlar Windows'un kendi ayarları. Her klavyede çalışır ve takılı bütün klavyeleri etkiler.")}
      </p>
      {kind === "mouse" ? (
        <>
          <Row label={tx("İmleç hızı")} help={tx("Windows'un standart değeri 10. Mouse'un kendi DPI'ı değişmez.")}>
            <Slider label={tx("İmleç hızı")} value={state.speed} min={1} max={20} step={1} unit="" onCommit={(v) => set("speed", v)} />
          </Row>
          <Row label={tx("Mouse ivmesi")} help={tx("Açıkken hızlı hareket imleci daha uzağa götürür. Oyunlarda genelde kapatılır.")}>
            <OnOff label={tx("Mouse ivmesi")} value={state.accel === 1} onPick={(on) => void set("accel", on ? 1 : 0)} />
          </Row>
          <Row label={tx("Tekerlek hızı")} help={tx("Bir tık çevirince kaç satır kayacağı.")}>
            <Slider label={tx("Tekerlek hızı")} value={Math.min(20, state.lines)} min={1} max={20} step={1} unit={tx("satır")} onCommit={(v) => set("lines", v)} />
          </Row>
          <Row label={tx("Çift tıklama süresi")} help={tx("İki tık arasında beklenen en uzun süre.")}>
            <Slider label={tx("Çift tıklama süresi")} value={state.double} min={200} max={900} step={50} unit="ms" onCommit={(v) => set("double", v)} />
          </Row>
        </>
      ) : (
        <>
          <Row label={tx("Tekrar gecikmesi")} help={tx("Tuşa basılı tutunca harfin tekrarlamaya başlama süresi.")}>
            <Caps label={tx("Tekrar gecikmesi")} disabled={busy} options={DELAYS} value={state.delay} onPick={(v) => void set("delay", v)} />
          </Row>
          <Row label={tx("Tekrar hızı")} help={tx("Tuşa basılı tutarken harfin yazılma hızı. 31 en hızlısı.")}>
            <Slider label={tx("Tekrar hızı")} value={state.rate} min={0} max={31} step={1} unit="" onCommit={(v) => set("rate", v)} />
          </Row>
          <Row label={tx("Dene")}>
            <input className="field w-full max-w-md" placeholder={tx("Buraya tıkla ve bir tuşa basılı tut")} aria-label={tx("Dene")} />
          </Row>
        </>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        {first && keys.some((key) => first[key] !== state[key]) && (
          <button type="button" className="cap" disabled={busy} onClick={() => goBack(first)}>
            {tx("Değişiklikleri geri al")}
          </button>
        )}
        <button type="button" className="cap" disabled={busy} onClick={() => goBack(BASIC_DEFAULT)}>
          {tx("Windows varsayılanına dön")}
        </button>
      </div>
    </section>
  );
}
