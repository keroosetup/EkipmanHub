import type { Peripheral } from "../core/types";

type K = [string, number?] | number; // sayı = boşluk
const letters = (s: string): K[] => s.split("").map((c) => [c] as K);
const f = (a: number): K[] => [0, 1, 2, 3].map((i) => [`F${a + i}`] as K);
const FROW: K[] = [["Esc"], 0.25, ...f(1), 0.25, ...f(5), 0.25, ...f(9), 0.25, ["Ins"], ["Del"]];
const base = (nav: boolean): K[][] => [
  [[nav ? "~" : "Esc"], ...letters("1234567890-="), ["Back", 2], ...(nav ? [["Home"] as K] : [])],
  [["Tab", 1.5], ...letters("QWERTYUIOP[]"), ["\\", 1.5], ...(nav ? [["PgUp"] as K] : [])],
  [["Caps", 1.75], ...letters("ASDFGHJKL;'"), ["Enter", 2.25], ...(nav ? [["PgDn"] as K] : [])],
  nav ? [["Shift", 2.25], ...letters("ZXCVBNM,./"), ["Shift", 1.75], ["↑"], ["End"]] : [["Shift", 2.25], ...letters("ZXCVBNM,./"), ["Shift", 2.75]],
  nav ? [["Ctrl", 1.25], ["Win", 1.25], ["Alt", 1.25], ["", 6.25], ["Alt"], ["Fn"], ["Ctrl"], ["←"], ["↓"], ["→"]]
    : [["Ctrl", 1.25], ["Win", 1.25], ["Alt", 1.25], ["", 6.25], ["Alt", 1.25], ["Win", 1.25], ["Fn", 1.25], ["Ctrl", 1.25]],
];
/** Modelin adından tuş düzenini seçer; bilinmiyorsa %75 çizilir. */
export function layoutFor(name: string): "60" | "65" | "75" {
  if (/(^|\D)6[0-4](\D|$)/.test(name)) return "60";
  if (/(^|\D)6[5-9](\D|$)/.test(name)) return "65";
  return "75";
}
function KeyboardArt({ name }: { name: string }) {
  const kind = layoutFor(name), rows = kind === "60" ? base(false) : kind === "65" ? [[["Esc"] as K, ...base(true)[0]!.slice(1)], ...base(true).slice(1)] : [FROW, ...base(true)];
  const U = 40, w = (kind === "60" ? 15 : 16) * U, h = rows.length * U + (kind === "75" ? 10 : 0);
  return (
    <svg viewBox={`-20 -20 ${w + 40} ${h + 40}`} className="h-full w-full" aria-hidden="true">
      <rect x="-18" y="-18" width={w + 36} height={h + 36} rx="14" fill="#1b1f26" stroke="#4c5563" strokeWidth="2" />
      <rect x="-6" y="-6" width={w + 12} height={h + 12} rx="7" fill="#1f4f49" />
      {rows.map((r, ri) => { let x = 0; const y = ri * U + (kind === "75" && ri ? 10 : 0); return r.map((k, i) => {
        if (typeof k === "number") { x += k * U; return null; }
        const kw = (k[1] ?? 1) * U, at = x; x += kw; const accent = k[0] === "Esc" || k[0] === "Enter";
        return <g key={`${ri}-${i}`}><rect x={at + 2} y={y + 2} width={kw - 4} height={U - 4} rx="5" fill={accent ? "#2c6d65" : "#2a303a"} /><rect x={at + 5} y={y + 3} width={kw - 10} height={U - 11} rx="4" fill={accent ? "#6cc3b7" : "#4a5464"} /><text x={at + 10} y={y + 18} fontSize={k[0].length > 1 ? 9 : 12} fontWeight="600" fill={accent ? "#14231f" : "#ebe7dc"}>{k[0]}</text></g>;
      }); })}
    </svg>
  );
}
const MouseArt = () => (
  <svg viewBox="0 0 260 340" className="h-full w-full" aria-hidden="true">
    <defs><linearGradient id="shell" x1="0" x2="1"><stop offset="0" stopColor="#343c48" /><stop offset=".35" stopColor="#566173" /><stop offset=".7" stopColor="#48525f" /><stop offset="1" stopColor="#2a303a" /></linearGradient></defs>
    <path d="M130 14C182 14 208 44 211 98C213 136 203 158 207 200C213 262 194 326 130 326C66 326 47 262 53 200C57 158 47 136 49 98C52 44 78 14 130 14Z" fill="url(#shell)" stroke="#1b1f26" strokeWidth="4" />
    <path d="M130 16V150M52 150C80 164 180 164 208 150" fill="none" stroke="#1b1f26" strokeWidth="3" />
    <rect x="117" y="52" width="26" height="62" rx="13" fill="#1b1f26" /><rect x="122" y="60" width="16" height="46" rx="8" fill="#6cc3b7" /><path d="M122 70h16M122 79h16M122 88h16M122 97h16" stroke="#2c6d65" strokeWidth="2" />
    <rect x="124" y="126" width="12" height="16" rx="4" fill="#1b1f26" />
    <path d="M50 122C46 124 45 150 50 158M52 166C47 170 46 196 50 204" fill="none" stroke="#6cc3b7" strokeWidth="7" strokeLinecap="round" />
  </svg>
);
const HeadsetArt = () => (
  <svg viewBox="0 0 320 300" className="h-full w-full" aria-hidden="true"><path d="M58 176C48 74 100 28 160 28S272 74 262 176" fill="none" stroke="#566173" strokeWidth="20" strokeLinecap="round" /><path d="M78 164C74 88 112 54 160 54S246 88 242 164" fill="none" stroke="#2a303a" strokeWidth="12" />
    {[60, 260].map((x) => <g key={x}><rect x={x - 34} y="150" width="68" height="112" rx="32" fill="#4a5464" stroke="#1b1f26" strokeWidth="4" /><circle cx={x} cy="206" r="17" fill="none" stroke="#6cc3b7" strokeWidth="6" /></g>)}</svg>
);
const PadArt = () => (
  <svg viewBox="0 0 380 260" className="h-full w-full" aria-hidden="true"><path d="M104 44H276C330 44 352 118 356 178C359 226 318 238 292 202L268 170H112L88 202C62 238 21 226 24 178C28 118 50 44 104 44Z" fill="#4a5464" stroke="#1b1f26" strokeWidth="4" />
    {[[116, 96], [232, 142]].map(([x, y]) => <g key={x}><circle cx={x} cy={y} r="28" fill="#1b1f26" /><circle cx={x} cy={y} r="19" fill="#566173" /></g>)}
    <path d="M148 122v40M128 142h40" stroke="#1b1f26" strokeWidth="14" strokeLinecap="round" />{[[270, 72], [292, 94], [248, 94], [270, 116]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="9" fill="#6cc3b7" />)}</svg>
);
const MicArt = () => (
  <svg viewBox="0 0 200 300" className="h-full w-full" aria-hidden="true"><rect x="60" y="16" width="80" height="150" rx="40" fill="#4a5464" stroke="#1b1f26" strokeWidth="4" /><path d="M72 62h56M72 84h56M72 106h56" stroke="#1b1f26" strokeWidth="5" strokeLinecap="round" /><path d="M38 118v12a62 62 0 0 0 124 0v-12M100 192v66M62 268h76" fill="none" stroke="#6cc3b7" strokeWidth="12" strokeLinecap="round" /></svg>
);
/** Programa özgü çizimler: üreticilerin ürün fotoğrafı veya logosu kullanılmaz. */
export function DeviceArt({ device }: { device: Peripheral }) {
  return device.category === "keyboard" ? <KeyboardArt name={device.name} /> : device.category === "mouse" ? <MouseArt /> : device.category === "gamepad" ? <PadArt /> : device.category === "mic" ? <MicArt /> : <HeadsetArt />;
}
