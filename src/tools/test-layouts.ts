import { tx } from "../shared/i18n";

/** Test ekranındaki tuş: tarayıcının tuş kodu (boşsa Windows'a hiç bildirilmez, Fn gibi), etiketi ve genişliği. */
export interface TestKey {
  code: string;
  label: string;
  width: number;
}
/** Sayı: o kadar tuşluk boşluk. */
export type TestCell = TestKey | number;
export interface TestLayout {
  id: string;
  label: string;
  rows: readonly (readonly TestCell[])[];
}
const key = (code: string, label: string, width = 1): TestKey => ({ code, label, width });
const letters = (text: string): TestKey[] => [...text].map((c) => key(`Key${c}`, c));

const esc = key("Escape", "Esc");
const tick = key("Backquote", "`");
const del = key("Delete", "Del");
const ins = key("Insert", "Ins");
const home = key("Home", "Home");
const end = key("End", "End");
const pageUp = key("PageUp", "PgUp");
const pageDown = key("PageDown", "PgDn");
const print = key("PrintScreen", "PrtSc");
const up = key("ArrowUp", "↑");
const arrows = [key("ArrowLeft", "←"), key("ArrowDown", "↓"), key("ArrowRight", "→")];

/** gap: Esc ile F1 arasındaki boşluk; dörtlü öbeklerin arası onun yarısıdır. */
function functions(gap: number): TestCell[] {
  const row: TestCell[] = [esc];
  if (gap) row.push(gap);
  for (let i = 1; i <= 12; i++) {
    if (gap && (i === 5 || i === 9)) row.push(gap / 2);
    row.push(key(`F${i}`, `F${i}`));
  }
  return row;
}
const numbers = (first: TestKey): TestKey[] => [first, ...[..."1234567890"].map((n) => key(`Digit${n}`, n)), key("Minus", "-"), key("Equal", "="), key("Backspace", "Back", 2)];
const rowQ = [key("Tab", "Tab", 1.5), ...letters("QWERTYUIOP"), key("BracketLeft", "["), key("BracketRight", "]"), key("Backslash", "\\", 1.5)];
const rowA = [key("CapsLock", "Caps", 1.75), ...letters("ASDFGHJKL"), key("Semicolon", ";"), key("Quote", "'"), key("Enter", "Enter", 2.25)];
const rowZ = (right: number): TestKey[] => [
  key("ShiftLeft", "Shift", 2.25), ...letters("ZXCVBNM"), key("Comma", ","), key("Period", "."), key("Slash", "/"), key("ShiftRight", "Shift", right),
];
const left = (space: number): TestKey[] => [key("ControlLeft", "Ctrl", 1.25), key("MetaLeft", "Win", 1.25), key("AltLeft", "Alt", 1.25), key("Space", "Space", space)];
/** Ok tuşları ana bölümün içinde olan alt sıra. */
const compact = (space = 6.25): TestKey[] => [...left(space), key("AltRight", "AltGr"), key("", "Fn"), key("ControlRight", "Ctrl"), ...arrows];
const bottom = [...left(6.25), key("AltRight", "AltGr", 1.25), key("", "Fn", 1.25), key("ContextMenu", tx("Menü"), 1.25), key("ControlRight", "Ctrl", 1.25)];
const numpad: readonly TestCell[][] = [
  [key("NumLock", "Num"), key("NumpadDivide", "/"), key("NumpadMultiply", "*"), key("NumpadSubtract", "-")],
  [key("Numpad7", "7"), key("Numpad8", "8"), key("Numpad9", "9"), key("NumpadAdd", "+")],
  [key("Numpad4", "4"), key("Numpad5", "5"), key("Numpad6", "6"), 1],
  [key("Numpad1", "1"), key("Numpad2", "2"), key("Numpad3", "3"), key("NumpadEnter", "Ent")],
  [key("Numpad0", "0", 2), key("NumpadDecimal", "."), 1],
];
const GAP = 0.25;
const tkl: readonly TestCell[][] = [
  [...functions(1), GAP, print, key("ScrollLock", "ScrLk"), key("Pause", "Pause")],
  [...numbers(tick), GAP, ins, home, pageUp],
  [...rowQ, GAP, del, end, pageDown],
  [...rowA, 3.25],
  [...rowZ(2.75), 1.25, up, 1],
  [...bottom, GAP, ...arrows],
];

export const TEST_LAYOUTS: readonly TestLayout[] = [
  { id: "60", label: tx("%60 (61 tuş)"), rows: [numbers(esc), rowQ, rowA, rowZ(2.75), bottom] },
  { id: "65", label: tx("%65 (67 tuş)"), rows: [[...numbers(esc), del], [...rowQ, pageUp], [...rowA, pageDown], [...rowZ(1.75), up, 1], compact()] },
  { id: "68", label: tx("68 tuş"), rows: [[...numbers(esc), del], [...rowQ, pageUp], [...rowA, pageDown], [...rowZ(1.75), up, end], compact()] },
  { id: "75", label: tx("%75 (82 tuş)"), rows: [[...functions(0.5), ins, del], [...numbers(tick), end], [...rowQ, pageUp], [...rowA, pageDown], [...rowZ(1.75), up, 1], compact()] },
  { id: "85", label: tx("84-85 tuş"), rows: [[...functions(0), print, ins, del], [...numbers(tick), home], [...rowQ, pageUp], [...rowA, pageDown], [...rowZ(1.75), up, end], compact()] },
  { id: "87", label: tx("%80 TKL (87 tuş)"), rows: tkl },
  {
    id: "98",
    label: tx("%96 (98-100 tuş)"),
    rows: [[...functions(0), del, print, GAP, home, end, pageUp, pageDown], ...[numbers(tick), rowQ, rowA, [...rowZ(1.75), up], compact(5.25)].map((row, i) => [...row, GAP, ...(numpad[i] ?? [])])],
  },
  { id: "104", label: tx("%100 (104 tuş)"), rows: tkl.map((row, i) => (i ? [...row, GAP, ...(numpad[i - 1] ?? [])] : [...row, 4.25])) },
];
export const keyCodes = (layout: TestLayout): string[] => layout.rows.flat().flatMap((cell) => (typeof cell !== "number" && cell.code ? [cell.code] : []));

/** Bağlı klavyenin adından en yakın test düzeni. */
export function guessLayout(name: string): string {
  const size = Number(/(?:^|\D)(6[0-8]|75|8[0-7]|9[68]|10[048])(?:\D|$)/.exec(name)?.[1]);
  if (!size) return /rs6/i.test(name) && !/rs7/i.test(name) ? "65" : "75";
  if (size <= 64) return "60";
  if (size <= 67) return "65";
  if (size === 68) return "68";
  if (size === 75) return "75";
  if (size === 84 || size === 85) return "85";
  if (size < 90) return "87";
  return size < 100 ? "98" : "104";
}
