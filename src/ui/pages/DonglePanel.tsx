import { useState } from "react";
import { LAMPS } from "../../drivers/receiver";
import { tx } from "../../shared/i18n";
import type { DongleScreen, Light, MouseState } from "../../shared/types";
import { isOff } from "../../state/settings/light";
import { place } from "../../tools/dongle-image";
import { Caps, Labelled, OnOff, Row } from "../parts/basic";
import { LightEditor } from "../parts/LightEditor";
import { DonglePictures, type Picture } from "./DonglePictures";
import type { MouseTools } from "./MousePage";

export const hasDongle = (s: MouseState): boolean => !!(s.dongleLight || s.dongleScreen || s.dongleLamps);

const GREEN = "#59c878";
const YELLOW = "#eab35c";
const RED = "#ee8379";
const LAMP_COLORS = ["transparent", GREEN, YELLOW, "#6ea8ff"];
const BREATHES = /nefes|yanıp/i;
const CYCLES = /döngü|tayf|neon|dalga|kayan|akış|kovalama|yoyo|renkli/i;
function glow(light: Light | null | undefined, battery: number | null): { color: string; strength: number; motion: string } {
  const mode = light?.mode ?? "";
  if (!light || isOff(mode)) return { color: "var(--color-line)", strength: 0, motion: "" };
  const motion = BREATHES.test(mode) ? "glow-breathe" : CYCLES.test(mode) ? "glow-cycle" : "";
  const strength = light.brightness != null ? 0.25 + (light.brightness / 100) * 0.75 : 1;
  if (/pil/i.test(mode)) {
    const level = battery ?? 100;
    return { color: level > 50 ? GREEN : level > 20 ? YELLOW : RED, strength, motion };
  }
  if (light.color && (!light.colorModes || light.colorModes.includes(mode))) return { color: light.color, strength, motion };
  return { color: motion === "glow-cycle" ? "#ff5a5a" : "#f2f2f2", strength, motion };
}
const HOME_TEXT = { "mouse-stats": "Mouse", "usb-monitor": "USB", media: tx("Resmin") } as const;
function ScreenArt({ screen, picture }: { screen: DongleScreen; picture: Picture | null }) {
  const at = picture && place(picture.w, picture.h, screen.width, screen.height, picture.crop);
  return (
    <>
      <rect x="66" y="38" width="128" height="68" rx="5" fill={screen.enabled ? "#0b2233" : "#050505"} />
      {picture && at && screen.enabled && screen.home === "media" ? (
        <svg x="66" y="38" width="128" height="68" viewBox={`0 0 ${screen.width} ${screen.height}`}>
          <rect width={screen.width} height={screen.height} fill={picture.crop.back} />
          <image href={picture.url} x={at.x} y={at.y} width={at.w} height={at.h} preserveAspectRatio="none" />
        </svg>
      ) : (
        <text x="130" y="77" textAnchor="middle" fontSize="13" fontWeight="600" fill={screen.enabled ? "#d7ecff" : "#55585e"}>
          {screen.enabled ? HOME_TEXT[screen.home] : tx("Kapalı")}
        </text>
      )}
    </>
  );
}
/** Işığın o anki hali, küçük bir alıcı çizimi üstünde canlı görünür. */
function DongleArt({ s, picture }: { s: MouseState; picture: Picture | null }) {
  const { dongleLight: light, dongleLamps: lamps, dongleScreen: screen } = s;
  const { color, strength, motion } = glow(light, s.batteryPercent);
  return (
    <svg viewBox="0 0 220 150" className="h-36 w-52 shrink-0" role="img" aria-label={tx("Alıcının önizlemesi")}>
      <rect x="4" y="52" width="46" height="46" rx="3" fill="#8f949c" />
      <rect x="12" y="62" width="10" height="8" fill="#3a3d42" />
      <rect x="12" y="80" width="10" height="8" fill="#3a3d42" />
      <rect x="48" y="22" width="164" height="106" rx="18" fill="#17181b" stroke="#4a4d53" strokeWidth="2" />
      {screen && <ScreenArt screen={screen} picture={picture} />}
      {lamps?.map((n, i) => (
        <circle key={i} cx={100 + i * 30} cy="75" r="7" fill={LAMP_COLORS[n]} stroke="#4a4d53" strokeWidth="2" />
      ))}
      {light && (
        <g className={motion} style={{ color }}>
          <rect x="60" y={screen ? 114 : 70} width="140" height={screen ? 5 : 10} rx="5" fill="currentColor" opacity={strength} />
          <rect x="54" y={screen ? 108 : 60} width="152" height={screen ? 17 : 30} rx="12" fill="currentColor" opacity={strength * 0.22} />
        </g>
      )}
    </svg>
  );
}
function summary(light: Light | null | undefined, screen: DongleScreen | null | undefined): string {
  const colored = light?.color != null;
  if (colored && screen) return tx("Işığının rengini ve ekranındaki resmi buradan değiştirirsin.");
  if (screen) return tx("Ekranında ne görüneceğini buradan seçersin.");
  return colored ? tx("Işığının rengini, efektini ve parlaklığını buradan seçersin.") : tx("Bu alıcının rengi değişmiyor, ışığın neyi göstereceğini seçebilirsin.");
}
/** Mouse'un kendi ışığında renk varsa tek tuşla alıcıya taşınır. */
function SameColor({ s, set }: { s: MouseState; set: MouseTools["set"] }) {
  const light = s.dongleLight;
  const color = [s.lighting, ...(s.zones ?? [])].find((l) => l?.color && !isOff(l.mode))?.color;
  if (light?.color == null || !color || color.toLowerCase() === light.color.toLowerCase()) return null;
  const { colorModes } = light;
  const colorful = !colorModes || colorModes.includes(light.mode ?? "");
  const mode = colorful ? light.mode : (colorModes.find((m) => m === "Sabit") ?? colorModes[0] ?? light.mode);
  return (
    <button type="button" className="cap mt-3 flex items-center gap-2" onClick={() => void set("dongleLight", { ...light, mode, color })}>
      <span className="size-3.5 rounded-full border border-line" style={{ background: color }} />
      {tx("Mouse'un rengiyle aynı yap")}
    </button>
  );
}

export function DonglePanel({ id, session, set, row }: MouseTools & { id: string }) {
  const { status: s, client } = session;
  const { dongleLight: light, dongleScreen: screen, dongleLamps: lamps } = s;
  const [first, setFirst] = useState<Picture | null>(null);
  return (
    <>
      <div className="flex flex-wrap items-center gap-6 border-b border-line/60 py-5">
        <DongleArt s={s} picture={first} />
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="text-lg font-semibold">{tx("Alıcın")}</h2>
          <p className="text-dim">{summary(light, screen)}</p>
          <SameColor s={s} set={set} />
        </div>
      </div>
      {light && (
        <Row label={tx("Alıcı ışığı")} help={light.color != null ? tx("Dongle üzerindeki LED.") : tx("Işık hangi bilgiyi göstersin?")} {...row("dongleLight")}>
          <LightEditor light={light} onChange={(l) => set("dongleLight", l)} />
        </Row>
      )}
      {lamps && (
        <Row label={tx("Alıcı ışıkları")} help={tx("Üç küçük ışığın her biri ayrı bir bilgi gösterebilir.")} {...row("dongleLamps")}>
          {lamps.map((lamp, i) => (
            <Labelled key={i} label={tx("{0}. ışık", i + 1)}>
              <Caps
                label={tx("{0}. ışık", i + 1)}
                options={LAMPS.map((text, value) => ({ value, label: tx(text) }))}
                value={lamp}
                onPick={(v) =>
                  void set(
                    "dongleLamps",
                    lamps.map((x, k) => (k === i ? v : x)),
                  )
                }
              />
            </Labelled>
          ))}
        </Row>
      )}
      {screen && (
        <>
          <Row label={tx("Ekran")} {...row("dongleScreen")}>
            <OnOff label={tx("Ekran")} value={screen.enabled} onPick={(enabled) => void set("dongleScreen", { ...screen, enabled })} />
            {screen.enabled && (
              <>
                <Labelled label={tx("Gösterdiği")}>
                  <Caps
                    label={tx("Gösterdiği")}
                    options={[
                      { value: "mouse-stats" as const, label: tx("Mouse bilgileri") },
                      { value: "usb-monitor" as const, label: tx("USB göstergesi") },
                      { value: "media" as const, label: tx("Kendi resmin") },
                    ]}
                    value={screen.home}
                    onPick={(home) => void set("dongleScreen", { ...screen, home })}
                  />
                </Labelled>
                <label className="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" className="accent-teal" checked={screen.doubleTap} onChange={(e) => void set("dongleScreen", { ...screen, doubleTap: e.target.checked })} />
                  {tx("Ekrana iki kez dokununca üreticinin sayfası açılsın")}
                </label>
              </>
            )}
          </Row>
          {client?.writeDongleImages && (
            <DonglePictures
              id={id}
              screen={screen}
              onFirst={setFirst}
              onSent={() => {
                if (!screen.enabled || screen.home !== "media") void set("dongleScreen", { ...screen, enabled: true, home: "media" });
              }}
            />
          )}
        </>
      )}
    </>
  );
}
