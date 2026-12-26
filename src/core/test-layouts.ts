import { tx } from "./dil";
export type TestKey = [code: string, label: string, width?: number] | number;
const l = (s: string): TestKey[] => s.split("").map((c) => [`Key${c}`, c]);
const F = (gap: number): TestKey[] => [["Escape", "Esc"], ...(gap ? [gap] : []), ...Array.from({ length: 12 }, (_, i) => [...(gap && i && i % 4 === 0 ? [gap / 2] : []), [`F${i + 1}`, `F${i + 1}`]] as TestKey[]).flat()];
const digits = (first: TestKey): TestKey[] => [first, ..."1234567890".split("").map((n) => [`Digit${n}`, n] as TestKey), ["Minus", "-"], ["Equal", "="], ["Backspace", "Back", 2]];
const tick: TestKey = ["Backquote", "`"], esc: TestKey = ["Escape", "Esc"], del: TestKey = ["Delete", "Del"], up: TestKey = ["ArrowUp", "↑"];
const q: TestKey[] = [["Tab", "Tab", 1.5], ...l("QWERTYUIOP"), ["BracketLeft", "["], ["BracketRight", "]"], ["Backslash", "\\", 1.5]];
const a: TestKey[] = [["CapsLock", "Caps", 1.75], ...l("ASDFGHJKL"), ["Semicolon", ";"], ["Quote", "'"], ["Enter", "Enter", 2.25]];
const z = (right: number): TestKey[] => [["ShiftLeft", "Shift", 2.25], ...l("ZXCVBNM"), ["Comma", ","], ["Period", "."], ["Slash", "/"], ["ShiftRight", "Shift", right]];
const mods: TestKey[] = [["ControlLeft", "Ctrl", 1.25], ["MetaLeft", "Win", 1.25], ["AltLeft", "Alt", 1.25], ["Space", "Space", 6.25]];
const arrows: TestKey[] = [["ArrowLeft", "←"], ["ArrowDown", "↓"], ["ArrowRight", "→"]];
const small: TestKey[] = [...mods, ["AltRight", "AltGr"], ["", "Fn"], ["ControlRight", "Ctrl"], ...arrows];
const wide: TestKey[] = [...mods, ["AltRight", "AltGr", 1.25], ["", "Fn", 1.25], ["ContextMenu", "Menü", 1.25], ["ControlRight", "Ctrl", 1.25]];
const pu: TestKey = ["PageUp", "PgUp"], pd: TestKey = ["PageDown", "PgDn"], end: TestKey = ["End", "End"], home: TestKey = ["Home", "Home"], ins: TestKey = ["Insert", "Ins"], prt: TestKey = ["PrintScreen", "PrtSc"];
const pad: TestKey[][] = [[["NumLock", "Num"], ["NumpadDivide", "/"], ["NumpadMultiply", "*"], ["NumpadSubtract", "-"]], [["Numpad7", "7"], ["Numpad8", "8"], ["Numpad9", "9"], ["NumpadAdd", "+"]], [["Numpad4", "4"], ["Numpad5", "5"], ["Numpad6", "6"], 1], [["Numpad1", "1"], ["Numpad2", "2"], ["Numpad3", "3"], ["NumpadEnter", "Ent"]], [["Numpad0", "0", 2], ["NumpadDecimal", "."], 1]];
const tkl: TestKey[][] = [[...F(1), 0.25, prt, ["ScrollLock", "ScrLk"], ["Pause", "Pause"]], [...digits(tick), 0.25, ins, home, pu], [...q, 0.25, del, end, pd], [...a, 3.25], [...z(2.75), 1.25, up, 1], [...wide, 0.25, ...arrows]];

export const TEST_LAYOUTS: { id: string; label: string; rows: TestKey[][] }[] = [
  { id: "60", label: tx("%60 (61 tuş)"), rows: [digits(esc), q, a, z(2.75), wide] },
  { id: "65", label: tx("%65 (67 tuş)"), rows: [[...digits(esc), del], [...q, pu], [...a, pd], [...z(1.75), up, 1], small] },
  { id: "68", label: tx("68 tuş"), rows: [[...digits(esc), del], [...q, pu], [...a, pd], [...z(1.75), up, end], small] },
  { id: "75", label: tx("%75 (82 tuş)"), rows: [[...F(0.5), ins, del], [...digits(tick), end], [...q, pu], [...a, pd], [...z(1.75), up, 1], small] },
  { id: "85", label: tx("84-85 tuş"), rows: [[...F(0), prt, ins, del], [...digits(tick), home], [...q, pu], [...a, pd], [...z(1.75), up, end], small] },
  { id: "87", label: tx("%80 TKL (87 tuş)"), rows: tkl },
  { id: "98", label: tx("%96 (98-100 tuş)"), rows: [[...F(0), del, prt, 0.25, home, end, pu, pd], ...[digits(tick), q, a, [...z(1.75), up], small.map((k) => (Array.isArray(k) && k[0] === "Space" ? ["Space", "Space", 5.25] as TestKey : k))].map((r, i) => [...r, ...[0.25], ...pad[i]!])] },
  { id: "104", label: tx("%100 (104 tuş)"), rows: tkl.map((r, i) => (i ? [...r, 0.25, ...pad[i - 1]!] : [...r, 4.25])) },
];
export const keyCodes = (rows: TestKey[][]): string[] => rows.flat().flatMap((k) => (Array.isArray(k) && k[0] ? [k[0]] : []));
/** Bağlı klavyenin adından en yakın test düzeni. */
export function guessLayout(name: string): string {
  const n = Number(/(?:^|\D)(6[0-8]|75|8[0-7]|9[68]|10[048])(?:\D|$)/.exec(name)?.[1]);
  if (!n) return /rs7/i.test(name) ? "75" : /rs6/i.test(name) ? "65" : "75";
  return n <= 64 ? "60" : n <= 67 ? "65" : n === 68 ? "68" : n === 75 ? "75" : n >= 84 && n <= 85 ? "85" : n < 90 ? "87" : n < 100 ? "98" : "104";
}
