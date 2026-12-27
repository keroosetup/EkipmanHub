import { tx } from "../core/dil";
import { useEffect, useState } from "react";
import { notify } from "../core/store";
import { BASIC_DEFAULT, type BasicKey, type BasicState } from "../core/basic";
import { Caps, OnOff, Row, Slider } from "./parts";

/** Sürücüsü olmayan her klavye ve mouse'ta çalışan Windows ayarları. Yazılan değer Windows'tan geri okunup gösterilir. */
export function BasicPanel({ kind }: { kind: "mouse" | "keyboard" }) {
  const [s, setS] = useState<BasicState | null | undefined>(undefined), [first, setFirst] = useState<BasicState | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; void (window.uph?.basic() ?? Promise.resolve(null)).catch(() => null).then((v) => { if (on) { setS(v); setFirst(v); } }); return () => { on = false; }; }, []);
  const write = async (list: [BasicKey, number][]) => {
    setBusy(true); let got: BasicState | null = null;
    for (const [k, v] of list) { got = (await window.uph?.basic(k, v).catch(() => null)) ?? null; if (!got || got[k] !== v) break; }
    setBusy(false); if (got) setS(got);
    if (!got || list.some(([k, v]) => got[k] !== v)) notify("Windows bu ayarı kabul etmedi.", "bad");
  };
  const set = (k: BasicKey, v: number) => void write([[k, v]]), keys: BasicKey[] = kind === "mouse" ? ["speed", "accel", "lines", "double"] : ["delay", "rate"];
  const back = (to: BasicState) => void write(keys.map((k) => [k, to[k]]));
  if (s === undefined) return <p className="text-dim">{tx("Windows ayarları okunuyor…")}</p>;
  if (!s) return <p className="text-dim">{tx("Windows ayarları okunamadı. Uygulamayı kapatıp yeniden aç.")}</p>;
  const three = (k: BasicKey, a: [number, string][]) => <Caps label={k} disabled={busy} options={a.map(([value, label]) => ({ value, label }))} value={s[k]} onPick={(v) => set(k, v)} />;
  return (
    <section aria-label={tx("Basit ayarlar")}><h2 className="text-lg font-semibold">{tx("Basit ayarlar")}</h2>
      <p className="mt-1 max-w-[70ch] text-dim">{kind === "mouse" ? tx("Bunlar Windows'un kendi ayarları. Her mouse'ta çalışır ve takılı bütün mouse'ları etkiler.") : tx("Bunlar Windows'un kendi ayarları. Her klavyede çalışır ve takılı bütün klavyeleri etkiler.")}</p>
      {kind === "mouse" ? <>
        <Row label={tx("İmleç hızı")} help={tx("Windows'un standart değeri 10. Mouse'un kendi DPI'ı değişmez.")}><Slider label={tx("İmleç hızı")} value={s.speed} min={1} max={20} step={1} unit="" onCommit={(v) => set("speed", v)} /></Row>
        <Row label={tx("Mouse ivmesi")} help={tx("Açıkken hızlı hareket imleci daha uzağa götürür. Oyunlarda genelde kapatılır.")}><OnOff label={tx("Mouse ivmesi")} value={s.accel === 1} onPick={(v) => set("accel", v ? 1 : 0)} /></Row>
        <Row label={tx("Tekerlek hızı")} help={tx("Bir tık çevirince kaç satır kayacağı.")}><Slider label={tx("Tekerlek hızı")} value={Math.min(20, s.lines)} min={1} max={20} step={1} unit={tx("satır")} onCommit={(v) => set("lines", v)} /></Row>
        <Row label={tx("Çift tıklama süresi")} help={tx("İki tık arasında beklenen en uzun süre.")}><Slider label={tx("Çift tıklama süresi")} value={s.double} min={200} max={900} step={50} unit="ms" onCommit={(v) => set("double", v)} /></Row>
      </> : <>
        <Row label={tx("Tekrar gecikmesi")} help={tx("Tuşa basılı tutunca harfin tekrarlamaya başlama süresi.")}>{three("delay", [[0, tx("Kısa")], [1, tx("Orta")], [2, tx("Uzun")], [3, tx("En uzun")]])}</Row>
        <Row label={tx("Tekrar hızı")} help={tx("Tuşa basılı tutarken harfin yazılma hızı. 31 en hızlısı.")}><Slider label={tx("Tekrar hızı")} value={s.rate} min={0} max={31} step={1} unit="" onCommit={(v) => set("rate", v)} /></Row>
        <Row label={tx("Dene")}><input className="field w-full max-w-md" placeholder={tx("Buraya tıkla ve bir tuşa basılı tut")} aria-label={tx("Dene")} /></Row>
      </>}
      <div className="mt-4 flex flex-wrap gap-3">{first && keys.some((k) => first[k] !== s[k]) && <button type="button" className="cap" disabled={busy} onClick={() => back(first)}>{tx("Değişiklikleri geri al")}</button>}
        <button type="button" className="cap" disabled={busy} onClick={() => back(BASIC_DEFAULT)}>{tx("Windows varsayılanına dön")}</button></div>
    </section>
  );
}
