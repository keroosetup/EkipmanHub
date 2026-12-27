import { expect, test } from "vitest";
import { createSupportedClient as keyClient } from "@openmouse/keyboard-protocol/drivers";
import { wrapKeyboard } from "../src/adapters/openmouse";
import { KEYBOARD_SETTINGS } from "../src/core/settings";

/** XVX M67 gibi konuşan sanal klavye (VIA 12, ışık kanalı 3). Gelen her komut sayılır. */
let pid = 0x6700;
export class Board {
  vendorId = 0x3151; productId = ++pid; productName = "M67"; opened = false; collections = [{ usagePage: 0xff60, usage: 0x61, inputReports: [], outputReports: [], featureReports: [], children: [] }];
  light = new Map<number, number[]>([[1, [240]], [2, [4]], [3, [128]], [4, [0, 255]]]); log: string[] = []; saveAnswers = true; private on = new Set<(e: unknown) => void>();
  async open() { this.opened = true; } async close() { this.opened = false; } addEventListener(_t: string, f: (e: unknown) => void) { this.on.add(f); } removeEventListener(_t: string, f: (e: unknown) => void) { this.on.delete(f); }
  async sendReport(_i: number, src: BufferSource) {
    const q = new Uint8Array(src instanceof ArrayBuffer ? src : (src as Uint8Array).slice().buffer), r = q.slice(); const [cmd, a, b] = q as unknown as number[];
    if (cmd === 1) r.set([0, 12], 1); else if (cmd === 2) this.log.push("bilgi"); else if (cmd === 0x11) r[1] = 4; else if (cmd === 0x0c) r[1] = 16; else if (cmd === 0x0d) r.set([2, 0], 1);
    else if (cmd === 8 && a === 3 && this.light.has(b!)) { this.log.push(`oku${b}`); r.set(this.light.get(b!)!, 3); } else if (cmd === 7 && a === 3) { this.log.push(`yaz${b}`); this.light.set(b!, [...q.slice(3, 3 + this.light.get(b!)!.length)]); } else if (cmd === 9) { this.log.push("kaydet"); if (!this.saveAnswers) return; } else if (cmd !== 9) r[0] = 0xff;
    setTimeout(() => { for (const f of this.on) f({ reportId: 0, device: this, data: new DataView(r.buffer) }); }, 1);
  }
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), L = KEYBOARD_SETTINGS.light;
const make = async () => { const board = new Board(), c = wrapKeyboard(keyClient(board as never)), s = await c.readStatus(); board.log.length = 0; return { board, c, s }; };
const writes = (b: Board) => b.log.filter((x) => /yaz|kaydet/.test(x)).join(" ");
test("renk değişince tek komut gider, kalıcı kayıt değişiklikler bitince bir kez yapılır", async () => {
  const { board, c, s } = await make(); let l = s.light!; for (const color of ["#00ff00", "#0000ff", "#ff00ff"]) { l = { ...l, color }; await c.setLight!(l); }
  expect(writes(board)).toBe("yaz4 yaz4 yaz4"); expect(L.equal!(l, (await c.readLight!())!)).toBe(true); expect(board.log).not.toContain("bilgi"); await wait(900); expect(writes(board)).toBe("yaz4 yaz4 yaz4 kaydet");
});
test("koyu renk seçilince klavye tonu tutar, 'kabul etmedi' denmez; yanlış renk yine yakalanır", async () => {
  const { c, s } = await make(); for (const color of ["#803030", "#102040", "#000000", "#777777", "#f0a030"]) { const l = { ...s.light!, color }; await c.setLight!(l); expect(L.equal!(l, (await c.readLight!())!), color).toBe(true); }
  expect(L.equal!({ ...s.light!, color: "#00ff00" }, (await c.readLight!())!)).toBe(false);
});
test("sürüklerken anında gösterilir, kaydedilmez; bağlantı kapanırken bekleyen kayıt yapılır", async () => {
  const { board, c, s } = await make(); await c.previewLight!({ ...s.light!, color: "#00ff00" }); await c.previewLight!({ ...s.light!, color: "#00ff00", brightness: 50 }); await wait(900); expect(writes(board)).toBe("yaz4 yaz1");
  await c.setLight!({ ...s.light!, color: "#00ff00", brightness: 50 }); await c.close(); expect(writes(board)).toBe("yaz4 yaz1 kaydet");
});
test("kayıt komutuna cevap vermeyen klavye kilitlenmez", async () => {
  const { board, c, s } = await make(); board.saveAnswers = false; await c.setLight!({ ...s.light!, mode: "Mod 9" }); await wait(2500); await c.setLight!({ ...s.light!, mode: "Mod 10" }); expect((await c.readLight!())!.mode).toBe("Mod 10"); await wait(900); expect(board.log.filter((x) => x === "kaydet")).toHaveLength(1);
});
