import { tx } from "../../shared/i18n";
import type { Device } from "../../shared/types";
import { mainDevices } from "../../state/devices";
import { useHub } from "../../state/hub";
import { useDevices } from "../use-devices";
import { DeviceCard } from "./DeviceCard";

const ORDER = ["keyboard", "mouse", "audio", "mic"];
const rank = (d: Device): number => ORDER.indexOf(d.category);
const isSound = (d: Device): boolean => d.category === "audio" || d.category === "mic";

export function HomePage() {
  const devices = useDevices();
  const error = useHub((s) => s.scanError);
  const scanned = useHub((s) => s.scanned);
  const sessions = useHub((s) => s.sessions);
  const showUnknown = useHub((s) => s.showUnknown);
  const picks = useHub((s) => s.picks);
  const hidden = useHub((s) => s.hidden);
  const real = devices.filter((d) => !d.demo && !hidden.includes(d.id));
  const main = mainDevices(real, { sessions, showUnknown, picks });
  /** Takılı klavye veya mouse var; yoksa istenirse demo cihazlar gösterilir. */
  const hasGear = main.some((d) => !isSound(d));
  const demos = hasGear ? [] : devices.filter((d) => d.demo);
  const cards = [...main, ...demos].sort((a, b) => rank(a) - rank(b));
  const title = main.length ? tx("Hangi cihazı ayarlamak istiyorsun?") : scanned ? tx("Bir cihaz tak") : tx("Cihazlar aranıyor…");
  return (
    <div className="page-in mx-auto flex min-h-full max-w-[1240px] flex-col justify-center">
      <div className="sheet mx-auto mb-7 w-fit text-center">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {!hasGear && scanned && (
          <p className="mt-1 text-dim">
            {tx("Mouse veya klavyeni taktığında burada kendiliğinden görünür.")}
            {demos.length > 0 && ` ${tx("Şimdilik demo cihazlarla gezebilirsin.")}`}
          </p>
        )}
        {error && <p className="mt-2 text-red">{tx("Cihaz taraması çalışmadı: {0}", error)}</p>}
      </div>
      <ul className="flex flex-wrap justify-center gap-6">
        {cards.map((d) => (
          <DeviceCard key={d.id} device={d} wide={cards.length === 1} compact={cards.length > 2} />
        ))}
      </ul>
    </div>
  );
}
