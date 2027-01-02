import { retryCase, setCaseLight, useCase, type CaseMode } from "../../lights/case-lights";
import { tx } from "../../shared/i18n";
import { setDemoHub, useUmbra } from "../../lights/umbra-state";
import { Caps, Row, type Option } from "../parts/basic";
import { ColorInput, Swatches } from "../parts/LightEditor";
import { Slider } from "../parts/Slider";
import { UmbraPanel } from "./UmbraPanel";

const MODES: readonly Option<CaseMode>[] = [
  { value: "own", label: tx("Kendi ışığı") },
  { value: "still", label: tx("Sabit renk") },
  { value: "breathe", label: tx("Nefes") },
  { value: "cycle", label: tx("Renk geçişi") },
  { value: "off", label: tx("Kapalı") },
];
/** Fan, hub, anakart ve diğer kasa parçalarının ışığı: hepsi birlikte tek renge boyanır. */
export function CasePage() {
  const { found, mode, color, brightness, failed } = useCase();
  const umbra = useUmbra((s) => !!s.leds);
  return (
    <>
      <h1 className="text-2xl font-semibold">{tx("Kasa ve fanlar")}</h1>
      <p className="mt-1 mb-5 text-dim">{tx("Fan, hub ve anakartın ışığı. AsiaHorse Umbra hub'da fan hızı da buradan değişir.")}</p>
      <UmbraPanel />
      {umbra && !found?.length ? null : !found ? (
        <p className="text-dim">{tx("Kasa parçaları aranıyor…")}</p>
      ) : found.length === 0 ? (
        <div className="max-w-[70ch] rounded-lg bg-tray p-6">
          <h2 className="font-semibold">{tx("Uygulamanın yönetebileceği bir kasa ışığı bulunamadı")}</h2>
          <p className="mt-2 text-dim">{tx("AsiaHorse Umbra hub ve Windows'un ortak ışık standardını destekleyen, bilgisayara USB ile bağlı parçalar çıkar. Yalnızca kumandayla çalışan fan hub'ını hiçbir program göremez.")}</p>
          <p className="mt-2 text-dim">{tx("Parçan destekliyorsa Windows Ayarları, Kişiselleştirme, Dinamik Aydınlatma bölümünde de görünür. Orada varsa ama burada yoksa bize bildir.")}</p>
          <button type="button" className="cap mt-4" onClick={() => setDemoHub(true)}>
            {tx("Örnek Umbra hub ile gez")}
          </button>
        </div>
      ) : (
        <>
          <ul className="mb-4 flex flex-wrap gap-2">
            {found.map((d, i) => (
              <li key={`${d.name}${i}`} className="rounded-md bg-tray px-3 py-2">
                {d.name || tx("Adını bildirmeyen parça")} <span className="text-dim">{tx("{0} ışık", d.lamps)}</span>
              </li>
            ))}
          </ul>
          {failed && (
            <p className="mb-3 text-red">
              {tx("Bir parçaya renk yazılamadı. Üreticinin ışık programı açıksa kapat.")}{" "}
              <button type="button" className="cap ml-2 text-legend" onClick={retryCase}>
                {tx("Yeniden dene")}
              </button>
            </p>
          )}
          <Row label={tx("Işık")} help={mode === "breathe" || mode === "cycle" ? tx("Uygulama açık kaldığı sürece çalışır.") : tx("Seçtiğin ışık bütün parçalara birlikte uygulanır.")}>
            <Caps label={tx("Işık")} options={MODES} value={mode} onPick={(m) => setCaseLight({ mode: m })} />
          </Row>
          {(mode === "still" || mode === "breathe") && (
            <Row label={tx("Renk")}>
              <div className="flex flex-wrap items-center gap-3">
                <ColorInput label={tx("Renk")} value={color} onDone={(c) => setCaseLight({ color: c })} />
                <Swatches value={color} onPick={(c) => setCaseLight({ color: c })} />
              </div>
            </Row>
          )}
          {mode !== "own" && mode !== "off" && (
            <Row label={tx("Parlaklık")}>
              <Slider label={tx("Parlaklık")} value={brightness} min={5} max={100} step={5} unit="%" onCommit={(b) => setCaseLight({ brightness: b })} />
            </Row>
          )}
          {mode !== "own" && <p className="mt-4 text-dim">{tx("Renk hemen geri dönüyorsa Windows Ayarları'nda Dinamik Aydınlatma'yı kapat: aynı ışığı o da yönetiyor.")}</p>}
        </>
      )}
    </>
  );
}
