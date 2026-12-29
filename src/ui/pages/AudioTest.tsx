import { useEffect, useRef, useState } from "react";
import { tx } from "../../shared/i18n";
import type { Device } from "../../shared/types";
import { endpointOf, isRealEndpoint } from "../../sound/endpoints";
import { ToneTester } from "../../sound/tone-test";
import { Caps, Row, type Option } from "../parts/basic";
import { Slider } from "../parts/Slider";

const CHANNELS: readonly Option<number>[] = [
  { value: -1, label: tx("Sol") },
  { value: 0, label: tx("İkisi") },
  { value: 1, label: tx("Sağ") },
];
const FIRST_VOLUME = 10;
/** Kanal ve frekans denemesi. device verilirse çıkış olarak o kulaklık seçili gelir, eq verilirse ses o ayardan geçer. */
export function AudioTest({ eq, device }: { eq?: readonly number[]; device?: Device }) {
  const [outputs, setOutputs] = useState<readonly MediaDeviceInfo[]>([]);
  /** null: kullanıcı henüz seçmedi, takılı kulaklık kullanılır. */
  const [picked, setPicked] = useState<string | null>(null);
  const [volume, setVolume] = useState(FIRST_VOLUME);
  const [playing, setPlaying] = useState("");
  const [error, setError] = useState("");
  const tester = useRef<ToneTester | null>(null);
  useEffect(() => {
    let live = true;
    const read = async (): Promise<void> => {
      const list = (await navigator.mediaDevices?.enumerateDevices().catch(() => [])) ?? [];
      if (live) setOutputs(list.filter((d) => d.kind === "audiooutput" && isRealEndpoint(d) && !!d.deviceId));
    };
    const again = (): void => void read();
    again();
    navigator.mediaDevices?.addEventListener("devicechange", again);
    return () => {
      live = false;
      navigator.mediaDevices?.removeEventListener("devicechange", again);
    };
  }, []);
  useEffect(() => {
    const made = new ToneTester({ onState: setPlaying, onError: setError });
    tester.current = made;
    return () => made.stop();
  }, []);

  const own = device ? endpointOf(device, "audiooutput", outputs)?.deviceId : undefined;
  const wanted = picked ?? own ?? "";
  // Seçili çıkış çıkarıldıysa Windows'un varsayılanına dönülür.
  const sink = outputs.some((o) => o.deviceId === wanted) ? wanted : "";
  const play = (pan: number, sweep: boolean): void => {
    setError("");
    void tester.current?.play({ sink, volume, pan, sweep, eq });
  };
  return (
    <>
      <Row label={tx("Ses çıkışı")}>
        <select className="field w-96 max-w-full" aria-label={tx("Ses çıkışı")} value={sink} onChange={(e) => setPicked(e.target.value)}>
          <option value="">{tx("Windows varsayılanı")}</option>
          {outputs.map((o) => (
            <option key={o.deviceId} value={o.deviceId}>
              {o.label || tx("Adsız çıkış")}
            </option>
          ))}
        </select>
        {error && <p className="text-red">{error}</p>}
      </Row>
      <Row label={tx("Ses düzeyi")} help={tx("Kulağını korumak için düşük başla. Yeni düzey bir sonraki seste geçerli olur.")}>
        <Slider label={tx("Ses düzeyi")} value={volume} min={1} max={100} step={1} unit="%" onCommit={setVolume} />
      </Row>
      <Row label={tx("Kanal testi")} help={tx("Sol ve sağın doğru kulakta olduğunu denetler.")}>
        <Caps label={tx("Kanal")} options={CHANNELS} value={null} onPick={(pan) => play(pan, false)} />
      </Row>
      <Row label={tx("Frekans taraması")} help={tx("20 saniyede 20 Hz'den 20.000 Hz'e çıkar. Cızırtı veya kayıp olan yeri duyarsın.")}>
        <div className="flex items-center gap-4">
          <button type="button" className="cap" onClick={() => play(0, true)}>
            {tx("Taramayı başlat")}
          </button>
          <button type="button" className="cap" disabled={!playing} onClick={() => tester.current?.stop()}>
            {tx("Durdur")}
          </button>
          <span className="text-lg">{playing}</span>
        </div>
      </Row>
    </>
  );
}
