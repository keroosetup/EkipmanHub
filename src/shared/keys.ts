/** HID klavye kullanım kodu → etiket ve tuş genişliği (birim). */
type Row = readonly [label: string, width?: number];
const FN = 0x5221;
const LABELS = new Map<number, Row>([
  [0x28, ["Enter", 2.25]], [0x29, ["Esc"]], [0x2a, ["Back", 2]], [0x2b, ["Tab", 1.5]], [0x2c, ["Space", 6.25]],
  [0x2d, ["-"]], [0x2e, ["="]], [0x2f, ["["]], [0x30, ["]"]], [0x31, ["\\", 1.5]], [0x33, [";"]], [0x34, ["'"]], [0x35, ["`"]],
  [0x36, [","]], [0x37, ["."]], [0x38, ["/"]], [0x39, ["Caps", 1.75]],
  [0x46, ["PrtSc"]], [0x49, ["Ins"]], [0x4a, ["Home"]], [0x4b, ["PgUp"]], [0x4c, ["Del"]], [0x4d, ["End"]], [0x4e, ["PgDn"]],
  [0x4f, ["→"]], [0x50, ["←"]], [0x51, ["↓"]], [0x52, ["↑"]],
  [0xe0, ["Ctrl", 1.25]], [0xe1, ["Shift", 2.25]], [0xe2, ["Alt", 1.25]], [0xe3, ["Win", 1.25]],
  [0xe4, ["Ctrl", 1.25]], [0xe5, ["Shift", 2.75]], [0xe6, ["AltGr", 1.25]], [0xe7, ["Win", 1.25]],
  [FN, ["Fn", 1.25]],
  [0x27, ["0"]],
]);
for (let i = 0; i < 26; i++) LABELS.set(0x04 + i, [String.fromCharCode(65 + i)]);
for (let i = 0; i < 9; i++) LABELS.set(0x1e + i, [String(i + 1)]);
for (let i = 0; i < 12; i++) LABELS.set(0x3a + i, [`F${i + 1}`]);

export const keyLabel = (code: number): string => LABELS.get(code)?.[0] ?? `0x${code.toString(16)}`;
export const keyWidth = (code: number): number => LABELS.get(code)?.[1] ?? 1;
/** Klavyedeki yer: "satır:sütun" */
export const keyId = (row: number, col: number): string => `${row}:${col}`;
export function keyPlace(id: string): readonly [row: number, col: number] {
  const [row, col] = id.split(":").map(Number);
  return [row ?? 0, col ?? 0];
}
/** Standart %60 ANSI dizilim (demo klavye). */
export const ANSI_60: number[][] = [
  [0x29, 0x1e, 0x1f, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x2d, 0x2e, 0x2a],
  [0x2b, 0x14, 0x1a, 0x08, 0x15, 0x17, 0x1c, 0x18, 0x0c, 0x12, 0x13, 0x2f, 0x30, 0x31],
  [0x39, 0x04, 0x16, 0x07, 0x09, 0x0a, 0x0b, 0x0d, 0x0e, 0x0f, 0x33, 0x34, 0, 0x28],
  [0xe1, 0, 0x1d, 0x1b, 0x06, 0x19, 0x05, 0x11, 0x10, 0x36, 0x37, 0x38, 0, 0xe5],
  [0xe0, 0xe3, 0xe2, 0, 0, 0, 0x2c, 0, 0, 0xe6, 0xe7, FN, 0, 0xe4],
];
