import { Contrast, Moon, Sun, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { lang, tx } from "../shared/i18n";
import { clearBackdrop, hasBackdrop, setBackdrop, setStrength, showStrength } from "../state/backdrop";
import { setBatteryAlert, setDemo, setHidden, setShowUnknown } from "../state/choices";
import { openOverlay, useHub } from "../state/hub";
import { setLang } from "../state/start";
import { currentTheme, setTheme, type Theme } from "../state/theme";
import { saved } from "../state/storage";
import { Slider } from "./parts/Slider";
import { UpdateInfo } from "./Update";

function Check({ text, help, value, onPick, first }: { text: string; help: string; value: boolean; onPick(value: boolean): void; first?: boolean }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 ${first ? "" : "mt-3"}`}>
      <input type="checkbox" className="mt-1 accent-teal" checked={value} onChange={(e) => onPick(e.target.checked)} />
      <span>
        {text}
        <span className="block text-[13px] text-dim">{help}</span>
      </span>
    </label>
  );
}
const THEMES: readonly (readonly [Theme, string, LucideIcon])[] = [
  ["light", tx("Aydınlık"), Sun],
  ["dark", tx("Karanlık"), Moon],
  ["system", tx("Sistem"), Contrast],
];
function Interface() {
  const [theme, pick] = useState(currentTheme);
  return (
    <section className="mt-4 border-t border-line pt-3">
      <h2 className="font-semibold">{tx("Arayüz ayarları")}</h2>
      <label className="mt-2 block">
        <span className="mb-1 block text-dim">{tx("Dil")}</span>
        <select className="field w-full" value={lang()} onChange={(e) => void setLang(e.target.value === "en" ? "en" : "tr")}>
          <option value="tr">Türkçe</option>
          <option value="en">English</option>
        </select>
      </label>
      <span className="mb-1 mt-3 block text-dim">{tx("Tema")}</span>
      <div role="group" aria-label={tx("Tema")} className="segment">
        {THEMES.map(([id, text, Icon]) => (
          <button
            key={id}
            type="button"
            aria-pressed={theme === id}
            onClick={() => {
              pick(id);
              setTheme(id);
            }}
          >
            <Icon size={16} />
            {text}
          </button>
        ))}
      </div>
    </section>
  );
}
function Backdrop() {
  const file = useRef<HTMLInputElement>(null);
  const [on, setOn] = useState(hasBackdrop);
  const [busy, setBusy] = useState(false);
  const [strength, setShown] = useState(() => saved.backdrop.get());
  const run = async (job: Promise<void>): Promise<void> => {
    setBusy(true);
    await job;
    setOn(hasBackdrop());
    setBusy(false);
  };
  return (
    <section className="mt-4 border-t border-line pt-3">
      <h2 className="font-semibold">{tx("Arka plan")}</h2>
      <p className="text-[13px] text-dim">{tx("Kendi fotoğrafını seç. Fotoğraf yalnızca bu bilgisayarda kalır.")}</p>
      <input
        ref={file}
        type="file"
        accept="image/*"
        aria-label={tx("Arka plan fotoğrafı")}
        className="hidden"
        onChange={(e) => {
          const [photo] = e.target.files ?? [];
          // Aynı dosya yeniden seçilebilsin.
          e.target.value = "";
          if (photo) void run(setBackdrop(photo));
        }}
      />
      <div className="mt-2 flex gap-2">
        <button type="button" className="cap" disabled={busy} onClick={() => file.current?.click()}>
          {busy ? tx("Hazırlanıyor…") : on ? tx("Değiştir") : tx("Fotoğraf seç")}
        </button>
        {on && (
          <button type="button" className="cap" disabled={busy} onClick={() => void run(clearBackdrop())}>
            {tx("Kaldır")}
          </button>
        )}
      </div>
      {on && (
        <div className="mt-3">
          <span className="text-dim">{tx("Belirginlik")}</span>
          <Slider
            label={tx("Belirginlik")}
            value={strength}
            min={10}
            max={100}
            step={5}
            unit="%"
            onLive={showStrength}
            onCommit={(v) => {
              setStrength(v);
              setShown(v);
            }}
          />
        </div>
      )}
    </section>
  );
}
/** Sağ üstteki ayarlar menüsü. Açıkken üretici sayfası gizlenir. */
export function SettingsMenu({ onReport }: { onReport(): void }) {
  const demo = useHub((s) => s.showDemo);
  const unknown = useHub((s) => s.showUnknown);
  const battery = useHub((s) => s.batteryAlert);
  const hidden = useHub((s) => s.hidden);
  useEffect(openOverlay, []);
  return (
    <div className="menu-in absolute right-0 top-11 z-20 max-h-[calc(100vh-72px)] w-80 overflow-y-auto rounded-md border border-line bg-tray p-4 shadow-xl">
      <Check first text={tx("Demo cihazları göster")} help={tx("Yalnızca takılı mouse veya klavye yokken görünürler.")} value={demo} onPick={setDemo} />
      <Check text={tx("Tanınmayan klavye ve mouse'u göster")} help={tx("Taktığın cihaz ana sayfada çıkmıyorsa aç.")} value={unknown} onPick={setShowUnknown} />
      <Check text={tx("Pil azalınca haber ver")} help={tx("Pil bilgisi veren kablosuz cihazlarda %20'nin altında bildirim çıkar.")} value={battery} onPick={setBatteryAlert} />
      {hidden.length > 0 && (
        <button type="button" className="cap mt-3" onClick={() => setHidden([])}>
          {tx("Gizlenenleri geri getir")}
        </button>
      )}
      <Interface />
      <Backdrop />
      <button type="button" className="cap mt-4 w-full" onClick={onReport}>
        {tx("Sorun bildir")}
      </button>
      <UpdateInfo />
    </div>
  );
}
