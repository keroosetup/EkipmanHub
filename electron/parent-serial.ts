import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { errorText } from "../src/shared/errors";
import { instanceOf, parentSerial, realSerial } from "../src/shared/fingerprint";
import { isDict, parseJson } from "../src/shared/parse";
import type { RawHid } from "../src/shared/types";

/*
 * HID arayüzü seri numarasını bildirmiyorsa Windows'un cihaz ağacında yukarı çıkılır (CM_Get_Parent): bileşik cihazın üst düğümü
 * seri numarasını taşıyor olabilir. Yalnızca okunur, cihaza hiçbir şey gönderilmez. Ses yardımcısından ayrı ve kısa ömürlüdür.
 */
const CS = `
using System; using System.Text; using System.Runtime.InteropServices;
public static class EkipmanAgac {
  [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)] static extern int CM_Locate_DevNodeW(out uint node, string id, uint flags);
  [DllImport("cfgmgr32.dll")] static extern int CM_Get_Parent(out uint parent, uint node, uint flags);
  [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)] static extern int CM_Get_Device_IDW(uint node, StringBuilder text, int length, uint flags);
  public static string Up(string id) {
    uint node; StringBuilder all = new StringBuilder();
    if (CM_Locate_DevNodeW(out node, id, 0) != 0) return "";
    for (int i = 0; i < 4; i++) {
      uint parent; StringBuilder text = new StringBuilder(400);
      if (CM_Get_Parent(out parent, node, 0) != 0 || CM_Get_Device_IDW(parent, text, 400, 0) != 0) break;
      all.Append("|").Append(text); node = parent;
    }
    return all.ToString();
  }
}`;
export const treeScript = `param([string]$file)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -TypeDefinition @'
${CS}
'@
foreach ($id in [IO.File]::ReadAllLines($file)) { [Console]::WriteLine($id + [EkipmanAgac]::Up($id)) }
`;
/** Örnek kimliği → üst düğümleri, en yakını önce. Ulaşılamazsa null. */
export type Tree = (ids: readonly string[]) => Promise<ReadonlyMap<string, readonly string[]> | null>;
export function parseTree(text: string): Map<string, string[]> {
  return new Map(text.split(/\r?\n/).filter(Boolean).map((line) => {
    const [id = "", ...up] = line.split("|");
    return [id, up];
  }));
}
const LIMIT = 20_000;
export const windowsTree =
  (dir: string): Tree =>
  async (ids) => {
    if (process.platform !== "win32") return null;
    const [script, list] = [path.join(dir, "cihaz-agaci.ps1"), path.join(dir, "cihaz-agaci.txt")];
    try {
      await mkdir(dir, { recursive: true });
      await Promise.all([writeFile(script, treeScript, "utf8"), writeFile(list, ids.join("\r\n"), "utf8")]);
    } catch (e) {
      console.error("Cihaz ağacı:", errorText(e));
      return null;
    }
    return new Promise((resolve) => {
      execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script, list], { windowsHide: true, timeout: LIMIT }, (e, out) => resolve(e ? null : parseTree(out)));
    });
  };

const KEEP = 300;
/** Seri numarası bildirmeyen arayüzlere üst düğümünkini ekler. Öğrenilen cevap saklanır: aynı cihaz bir daha sorulmaz. */
export class ParentSerials {
  private readonly file: string;
  /** Örnek kimliği → seri numarası; üst düğümde de yoksa "". */
  private readonly found = new Map<string, string>();
  /** Bu açılışta sorulanlar; cevap gelmediyse yeniden sorulmaz. */
  private readonly asked = new Set<string>();
  private job: Promise<void> = Promise.resolve();
  constructor(
    dir: string,
    private readonly tree: Tree = windowsTree(dir),
  ) {
    this.file = path.join(dir, "cihaz-agaci.json");
    try {
      const old = parseJson(readFileSync(this.file, "utf8"));
      if (isDict(old)) for (const [id, serial] of Object.entries(old)) if (serial === "" || (typeof serial === "string" && realSerial(serial))) this.found.set(id, serial);
    } catch {
      // İlk açılış: dosya henüz yok.
    }
  }
  fill(list: readonly RawHid[]): RawHid[] {
    return list.map((d) => {
      const serial = realSerial(d.serialNumber) ? "" : this.found.get(instanceOf(d.path) ?? "");
      return serial ? { ...d, serialNumber: serial } : d;
    });
  }
  /** Bilinmeyenleri arka planda sorar; liste beklemez. */
  learn(list: readonly RawHid[]): Promise<void> {
    const ids = [...new Set(list.filter((d) => !realSerial(d.serialNumber)).map((d) => instanceOf(d.path)))].filter((id): id is string => !!id && !this.found.has(id) && !this.asked.has(id));
    if (!ids.length) return this.job;
    for (const id of ids) this.asked.add(id);
    this.job = this.job.then(() => this.ask(ids));
    return this.job;
  }
  private async ask(ids: readonly string[]): Promise<void> {
    const tree = await this.tree(ids);
    if (!tree) return;
    for (const id of ids) {
      const up = tree.get(id);
      if (up?.length) this.found.set(id, parentSerial(id, up));
    }
    await writeFile(this.file, JSON.stringify(Object.fromEntries([...this.found].slice(-KEEP)))).catch((e: unknown) => console.error("Cihaz ağacı:", errorText(e)));
  }
}
