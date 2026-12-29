import { useEffect, useRef, useState } from "react";
import type { MicLevel } from "../../shared/api";
import { tx } from "../../shared/i18n";
import { plainLabel } from "../../sound/endpoints";
import { setGate } from "../../sound/engine";
import { MicTester, type MicTest } from "../../sound/mic-test";
import { useSound } from "../../sound/store";
import { tryCall } from "../../state/desktop";
import { notify } from "../../state/hub";
import { OnOff, Row } from "../parts/basic";
import { Slider } from "../parts/Slider";
import { AtLogin } from "./AtLogin";

/** Mikrofon ayarları: Windows'taki ses düzeyi ve sessiz, gürültü engelleme ve kayıt denemesi. label Windows'taki tam addır. */
export function MicPanel({ label }: { label: string }) {
  const name = plainLabel(label);
  return (
    <>
      <Level name={name} />
      <NoiseGate name={name} />
      <Trial name={name} />
      <AtLogin />
    </>
  );
}
function Level({ name }: { name: string }) {
  /** undefined: okunuyor, null: okunamadı. */
  const [level, setLevel] = useState<MicLevel | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void tryCall("mic", null, name).then((now) => {
      if (live) setLevel(now);
    });
    return () => {
      live = false;
    };
  }, [name]);
  const set = async (change: Partial<MicLevel>): Promise<void> => {
    setBusy(true);
    const now = await tryCall("mic", null, name, change);
    setBusy(false);
    if (!now) {
      notify(tx("Windows bu mikrofonun ayarını değiştirmedi."), "bad");
      return;
    }
    setLevel(now);
    if (change.muted !== undefined) notify(now.muted ? tx("Mikrofon kapatıldı.") : tx("Mikrofon açıldı."));
  };
  return (
    <>
      <Row label={tx("Mikrofon")} help={tx("Kapatınca bütün programlarda sesin gitmez.")}>
        {level === undefined ? (
          <p className="text-dim">{tx("Okunuyor…")}</p>
        ) : level === null ? (
          <p className="text-dim">{tx("Windows'tan okunamadı. Mikrofonu çıkarıp yeniden tak.")}</p>
        ) : (
          <OnOff
            label={tx("Mikrofon")}
            value={!level.muted}
            onPick={(on) => {
              if (!busy) void set({ muted: !on });
            }}
          />
        )}
      </Row>
      {level && (
        <Row label={tx("Ses düzeyi")} help={tx("Konuşurken aşağıdaki çubuk sona dayanmasın.")}>
          <Slider label={tx("Mikrofon ses düzeyi")} value={level.volume} min={0} max={100} step={1} unit="%" onCommit={(volume) => set({ volume })} />
        </Row>
      )}
    </>
  );
}
function NoiseGate({ name }: { name: string }) {
  const on = useSound((s) => s.gate === name);
  const busy = useSound((s) => s.gateBusy);
  const talking = useSound((s) => s.talking);
  const set = async (wanted: boolean): Promise<void> => {
    const problem = await setGate(name, wanted);
    if (problem) notify(problem, "bad");
    else notify(wanted ? tx("Gürültü engelleme açıldı.") : tx("Gürültü engelleme kapatıldı."));
  };
  const status = on ? (talking ? tx("Seni duyuyor, mikrofon açık.") : tx("Sessizlik var, mikrofon kısık.")) : tx("Konuştuğun anda mikrofon kendiliğinden açılır.");
  return (
    <Row label={tx("Gürültü engelleme")} help={tx("Sen konuşmazken mikrofonu kısar: fan, klavye ve oda sesi karşıya gitmez. Discord ve oyunlar dahil bütün programlarda geçerlidir.")}>
      <OnOff
        label={tx("Gürültü engelleme")}
        value={on}
        onPick={(v) => {
          if (!busy) void set(v);
        }}
      />
      <p className="mt-2 max-w-[62ch] text-dim">{busy ? tx("Açılıyor…") : status}</p>
    </Row>
  );
}
const TEST_TEXT: Record<MicTest, string> = { rec: tx("Konuş, kaydediliyor…"), play: tx("Çalınıyor…"), live: tx("Dinleniyor…") };
const TOO_LOUD = 92;
function Trial({ name }: { name: string }) {
  const [level, setLevel] = useState(0);
  const [test, setTest] = useState<MicTest | null>(null);
  const [error, setError] = useState("");
  const tester = useRef<MicTester | null>(null);
  useEffect(() => {
    const made = new MicTester({ onLevel: setLevel, onState: setTest, onError: setError });
    tester.current = made;
    return () => made.stop();
  }, []);
  const start = (record: boolean): void => {
    setError("");
    void tester.current?.start(name, record);
  };
  return (
    <Row label={tx("Mikrofonu dene")} help={tx("Kayıt yalnızca bilgisayarının belleğinde durur, çalındıktan sonra silinir.")}>
      <div className="w-full">
        <div className="h-3 w-full max-w-[420px] overflow-hidden rounded-full bg-tray" role="meter" aria-label={tx("Ses seviyesi")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level)}>
          <div className={`h-full ${level > TOO_LOUD ? "bg-red" : "bg-teal"}`} style={{ width: `${level}%` }} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 pb-1">
          <button type="button" className="cap" disabled={!!test} onClick={() => start(false)}>
            {tx("Seviyeyi izle")}
          </button>
          <button type="button" className="cap" disabled={!!test} onClick={() => start(true)}>
            {tx("5 saniye kaydet ve dinle")}
          </button>
          <button type="button" className="cap" disabled={!test} onClick={() => tester.current?.stop()}>
            {tx("Durdur")}
          </button>
          <span className="text-dim">{test && TEST_TEXT[test]}</span>
        </div>
        {error && <p className="mt-2 text-red">{error}</p>}
      </div>
    </Row>
  );
}
