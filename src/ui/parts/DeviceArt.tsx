import type { Device } from "../../shared/types";

/* Programa özgü çizimler: üreticilerin ürün fotoğrafı veya logosu kullanılmaz. */
interface ArtKey {
  label: string;
  width: number;
}
type Cell = ArtKey | number; // sayı = boşluk
const key = (label: string, width = 1): ArtKey => ({ label, width });
const letters = (text: string): ArtKey[] => [...text].map((c) => key(c));
const functions = (first: number): ArtKey[] => [0, 1, 2, 3].map((i) => key(`F${first + i}`));
const GAP = 0.25;
const F_ROW: Cell[] = [key("Esc"), GAP, ...functions(1), GAP, ...functions(5), GAP, ...functions(9), GAP, key("Ins"), key("Del")];
/** nav: sağda bir sütun gezinme tuşu ve ok tuşları olan düzen. */
function mainRows(nav: boolean, corner: string): Cell[][] {
  const side = (label: string): ArtKey[] => (nav ? [key(label)] : []);
  return [
    [key(corner), ...letters("1234567890-="), key("Back", 2), ...side("Home")],
    [key("Tab", 1.5), ...letters("QWERTYUIOP[]"), key("\\", 1.5), ...side("PgUp")],
    [key("Caps", 1.75), ...letters("ASDFGHJKL;'"), key("Enter", 2.25), ...side("PgDn")],
    nav ? [key("Shift", 2.25), ...letters("ZXCVBNM,./"), key("Shift", 1.75), key("↑"), key("End")] : [key("Shift", 2.25), ...letters("ZXCVBNM,./"), key("Shift", 2.75)],
    nav
      ? [key("Ctrl", 1.25), key("Win", 1.25), key("Alt", 1.25), key("", 6.25), key("Alt"), key("Fn"), key("Ctrl"), key("←"), key("↓"), key("→")]
      : [key("Ctrl", 1.25), key("Win", 1.25), key("Alt", 1.25), key("", 6.25), key("Alt", 1.25), key("Win", 1.25), key("Fn", 1.25), key("Ctrl", 1.25)],
  ];
}
type Size = "60" | "65" | "75";
const LAYOUTS: Record<Size, Cell[][]> = { "60": mainRows(false, "Esc"), "65": mainRows(true, "Esc"), "75": [F_ROW, ...mainRows(true, "~")] };
/** Modelin adından tuş düzenini seçer; bilinmiyorsa %75 çizilir. */
export function layoutFor(name: string): Size {
  if (/(^|\D)6[0-4](\D|$)/.test(name)) return "60";
  return /(^|\D)6[5-9](\D|$)/.test(name) ? "65" : "75";
}
const UNIT = 40;
function KeyboardArt({ name }: { name: string }) {
  const size = layoutFor(name);
  const rows = LAYOUTS[size];
  const gap = size === "75" ? 10 : 0;
  const w = (size === "60" ? 15 : 16) * UNIT;
  const h = rows.length * UNIT + gap;
  return (
    <svg viewBox={`-20 -20 ${w + 40} ${h + 40}`} className="h-full w-full" aria-hidden="true">
      <rect x="-18" y="-18" width={w + 36} height={h + 36} rx="14" fill="#0d0d0d" stroke="#4a4a4a" strokeWidth="2" />
      <rect x="-6" y="-6" width={w + 12} height={h + 12} rx="7" fill="#1c1c1c" />
      {rows.map((row, r) => (
        <KeyRow key={r} row={row} y={r * UNIT + (r ? gap : 0)} />
      ))}
    </svg>
  );
}
function KeyRow({ row, y }: { row: readonly Cell[]; y: number }) {
  const starts = row.reduce<number[]>((list, cell, i) => [...list, (list[i] ?? 0) + (typeof cell === "number" ? cell : cell.width) * UNIT], [0]);
  return row.map((cell, i) => {
    if (typeof cell === "number") return null;
    const x = starts[i] ?? 0;
    const width = cell.width * UNIT;
    const accent = cell.label === "Esc" || cell.label === "Enter";
    return (
      <g key={i}>
        <rect x={x + 2} y={y + 2} width={width - 4} height={UNIT - 4} rx="5" fill={accent ? "#9a9a9a" : "#262626"} />
        <rect x={x + 5} y={y + 3} width={width - 10} height={UNIT - 11} rx="4" fill={accent ? "#e8e8e8" : "#4a4a4a"} />
        <text x={x + 10} y={y + 18} fontSize={cell.label.length > 1 ? 9 : 12} fontWeight="600" fill={accent ? "#111111" : "#f0f0f0"}>
          {cell.label}
        </text>
      </g>
    );
  });
}
const MouseArt = () => (
  <svg viewBox="0 0 260 340" className="h-full w-full" aria-hidden="true">
    <defs>
      <linearGradient id="shell" x1="0" x2="1">
        <stop offset="0" stopColor="#363636" />
        <stop offset=".35" stopColor="#606060" />
        <stop offset=".7" stopColor="#4e4e4e" />
        <stop offset="1" stopColor="#262626" />
      </linearGradient>
    </defs>
    <path
      d="M130 14C182 14 208 44 211 98C213 136 203 158 207 200C213 262 194 326 130 326C66 326 47 262 53 200C57 158 47 136 49 98C52 44 78 14 130 14Z"
      fill="url(#shell)"
      stroke="#0d0d0d"
      strokeWidth="4"
    />
    <path d="M130 16V150M52 150C80 164 180 164 208 150" fill="none" stroke="#0d0d0d" strokeWidth="3" />
    <rect x="117" y="52" width="26" height="62" rx="13" fill="#0d0d0d" />
    <rect x="122" y="60" width="16" height="46" rx="8" fill="#e8e8e8" />
    <path d="M122 70h16M122 79h16M122 88h16M122 97h16" stroke="#9a9a9a" strokeWidth="2" />
    <rect x="124" y="126" width="12" height="16" rx="4" fill="#0d0d0d" />
    <path d="M50 122C46 124 45 150 50 158M52 166C47 170 46 196 50 204" fill="none" stroke="#e8e8e8" strokeWidth="7" strokeLinecap="round" />
  </svg>
);
const HeadsetArt = () => (
  <svg viewBox="0 0 320 300" className="h-full w-full" aria-hidden="true">
    <path d="M58 176C48 74 100 28 160 28S272 74 262 176" fill="none" stroke="#606060" strokeWidth="20" strokeLinecap="round" />
    <path d="M78 164C74 88 112 54 160 54S246 88 242 164" fill="none" stroke="#262626" strokeWidth="12" />
    {[60, 260].map((x) => (
      <g key={x}>
        <rect x={x - 34} y="150" width="68" height="112" rx="32" fill="#4a4a4a" stroke="#0d0d0d" strokeWidth="4" />
        <circle cx={x} cy="206" r="17" fill="none" stroke="#e8e8e8" strokeWidth="6" />
      </g>
    ))}
  </svg>
);
const MicArt = () => (
  <svg viewBox="0 0 200 300" className="h-full w-full" aria-hidden="true">
    <rect x="60" y="16" width="80" height="150" rx="40" fill="#4a4a4a" stroke="#0d0d0d" strokeWidth="4" />
    <path d="M72 62h56M72 84h56M72 106h56" stroke="#0d0d0d" strokeWidth="5" strokeLinecap="round" />
    <path d="M38 118v12a62 62 0 0 0 124 0v-12M100 192v66M62 268h76" fill="none" stroke="#e8e8e8" strokeWidth="12" strokeLinecap="round" />
  </svg>
);
export function DeviceArt({ device }: { device: Pick<Device, "category" | "name"> }) {
  if (device.category === "keyboard") return <KeyboardArt name={device.name} />;
  if (device.category === "mouse") return <MouseArt />;
  return device.category === "mic" ? <MicArt /> : <HeadsetArt />;
}
