import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { connect, type Socket } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, expect, test } from "vitest";
import { WindowsHelper } from "../electron/sound/helper";
import { HelperPipe } from "../electron/sound/pipe";

/* Yardımcı programın (helper-script.ts) davranışını taklit eden sahte Windows: ses çıkışları ve mikrofonların düzeyi kalıcıdır. */
const encode = (s: string): string => Buffer.from(s).toString("base64");
const decode = (s: string): string => Buffer.from(s, "base64").toString();
interface Endpoint {
  name: string;
  volume: number;
  muted: boolean;
}
const HEADSET = "Kulaklık (HyperX)";
const MIC = "Mikrofon (Yeti)";
class Windows {
  outputs = new Map<string, Endpoint>([
    ["H", { name: HEADSET, volume: 60, muted: false }],
    ["M", { name: "LG (NVIDIA High Definition Audio)", volume: 30, muted: false }],
    ["R", { name: "Hoparlör (Realtek(R) Audio)", volume: 40, muted: false }],
  ]);
  current = "H";
  mics = new Map<string, { volume: number; muted: boolean }>([[MIC, { volume: 80, muted: false }]]);
  log: string[] = [];
  /** Hiç cevap verme. */
  frozen = false;
  started = 0;
  private sockets = new Set<Socket>();
  /** Yardımcı programı öldürür: Windows'taki değişiklikler olduğu gibi kalır. */
  kill(): void {
    for (const s of this.sockets) s.destroy();
    this.sockets.clear();
  }
  launch = (pipe: string): ChildProcess => {
    this.started++;
    let route: { via: string; vol: number; mute: boolean; home: string } | null = null;
    let gate: { name: string; base: number } | null = null;
    const answer = (line: string): string => {
      const [command, ...a] = line.split("|");
      const arg = (i: number): string => decode(a[i] ?? "");
      if (command === "list") return `ok${[...this.outputs].map(([id, e]) => `|${encode(id)};${encode(e.name)};${id === this.current ? 1 : 0}`).join("")}`;
      if (command === "route") {
        const via = this.outputs.get(arg(0));
        if (!via || !this.outputs.has(arg(1))) return "missing";
        route = { via: arg(0), vol: via.volume, mute: via.muted, home: arg(2) };
        via.muted = true;
        this.current = arg(0);
        return `ok;${route.vol};${route.mute ? 1 : 0}`;
      }
      if (command === "sync") return route && this.current === route.via ? "ok;0.4200;0.1000" : "changed";
      if (command === "unroute") {
        const via = route && this.outputs.get(route.via);
        if (route && via) {
          if (a[0] === "1") this.current = route.home;
          Object.assign(via, { volume: route.vol, muted: route.mute });
        }
        route = null;
        return "ok";
      }
      if (command === "fix") {
        if (this.current === arg(0)) this.current = arg(3);
        Object.assign(this.outputs.get(arg(0)) ?? {}, { volume: Number(a[1]), muted: a[2] === "1" });
        return "ok";
      }
      if (command === "mic") {
        const mic = this.mics.get(arg(0));
        if (!mic) return "missing";
        if (gate?.name === arg(0)) mic.volume = gate.base;
        if (a[1]) mic.volume = Number(a[1]);
        if (a[2]) mic.muted = a[2] === "1";
        if (gate?.name === arg(0)) gate.base = mic.volume;
        return `${mic.volume};${mic.muted ? 1 : 0}`;
      }
      if (command === "gate") {
        const mic = this.mics.get(arg(0));
        gate = mic ? { name: arg(0), base: mic.volume } : null;
        return mic ? "ok;0;-96" : "missing";
      }
      if (command === "cut" || command === "ungate") {
        const mic = gate && this.mics.get(gate.name);
        if (gate && mic) mic.volume = command === "cut" ? Math.max(0, gate.base - Number(a[0])) : gate.base;
        if (command === "ungate") gate = null;
        return command === "cut" ? `ok;${a[0]}` : "ok";
      }
      return "err";
    };
    const socket = connect(path.join(tmpdir(), pipe), () => socket.write("ready\n"));
    this.sockets.add(socket);
    let rest = "";
    socket.on("error", () => undefined);
    socket.on("data", (part) => {
      const lines = (rest + String(part)).split("\n");
      rest = lines.pop() ?? "";
      for (const line of lines) {
        this.log.push(line);
        if (!this.frozen) socket.write(`${answer(line)}\n`);
      }
    });
    return Object.assign(new EventEmitter(), { kill: () => true }) as unknown as ChildProcess;
  };
}
let dir = "";
let windows = new Windows();
const helper = (): WindowsHelper => new WindowsHelper(dir, windows.launch);
const record = (): string => path.join(dir, "ses-geri-al.json");
const exists = (file: string): Promise<boolean> =>
  stat(file).then(
    () => true,
    () => false,
  );
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "ses-"));
  windows = new Windows();
});

test("ses modu: ses hoparlör çıkışından geçirilir, kapanınca her şey eski haline döner", async () => {
  const h = helper();
  expect(await h.route(HEADSET)).toBeNull();
  // Ekran çıkışı değil hoparlör çıkışı seçilir; dönülecek yer kulaklıktır.
  expect(windows.log.at(-1)).toBe(`route|${encode("R")}|${encode("H")}|${encode("H")}`);
  expect(windows.current).toBe("R");
  expect(windows.outputs.get("R")?.muted).toBe(true);
  expect(await exists(record())).toBe(true);
  expect(await h.sync()).toBe("ok");
  expect([h.peak, h.reach]).toEqual([0.42, 0.1]);
  await h.unroute();
  expect(windows.current).toBe("H");
  expect(windows.outputs.get("R")).toMatchObject({ volume: 40, muted: false });
  expect(await exists(record())).toBe(false);
});
test("ses modu başlayamazsa nedeni anlaşılır yazılır", async () => {
  expect(await helper().route("Yok")).toContain("görünmüyor");
  windows.outputs.delete("M");
  windows.outputs.delete("R");
  expect(await helper().route(HEADSET)).toContain("başka bir ses çıkışı");
  expect(await new WindowsHelper(dir, () => null).route(HEADSET)).toContain("ulaşılamadı");
  expect(await new WindowsHelper(dir, () => null).mic("x")).toBeNull();
});
test("kullanıcı başka çıkış seçtiyse o seçim korunur, geçici çıkış yine düzelir", async () => {
  const h = helper();
  await h.route(HEADSET);
  windows.current = "M";
  expect(await h.sync()).toBe("moved");
  expect(h.peak).toBe(0);
  await h.unroute(false);
  expect(windows.current).toBe("M");
  expect(windows.outputs.get("R")).toMatchObject({ volume: 40, muted: false });
});
test("yardımcı program çalışırken kapanırsa bilgisayar sessiz kalmaz", async () => {
  const h = helper();
  await h.route(HEADSET);
  windows.kill();
  await new Promise((done) => setTimeout(done, 50));
  await h.unroute();
  expect(windows.started).toBe(2);
  expect(windows.current).toBe("H");
  expect(windows.outputs.get("R")).toMatchObject({ volume: 40, muted: false });
  expect(await exists(record())).toBe(false);
});
test("yardımcı ses modu sürerken kapanır ve yenisi açılırsa bilgisayar yine sessiz kalmaz", async () => {
  const h = helper();
  await h.route(HEADSET);
  windows.kill();
  await new Promise((done) => setTimeout(done, 50));
  // Öndeki programı soran saat bu arada yeni bir yardımcı açar; o, eskisinin yaptığını bilmez.
  await h.front();
  expect(windows.started).toBe(2);
  expect(await h.sync()).toBe("lost");
  await h.unroute();
  expect(windows.current).toBe("H");
  expect(windows.outputs.get("R")).toMatchObject({ volume: 40, muted: false });
  expect(await exists(record())).toBe(false);
});
test("yardımcı gürültü engelleme sürerken kapanırsa mikrofon kısık kalmaz ve engelleme sürer", async () => {
  const h = helper();
  await h.gate(MIC);
  await h.cut(24);
  windows.kill();
  await new Promise((done) => setTimeout(done, 50));
  expect(windows.mics.get(MIC)?.volume).toBe(56);
  // Üç komut üst üste gelse de sonuncusu geçerlidir.
  expect(await Promise.all([h.cut(0), h.cut(24), h.cut(0)])).toEqual([0, 24, 0]);
  expect(windows.started).toBe(2);
  expect(windows.mics.get(MIC)?.volume).toBe(80);
  await h.cut(24);
  expect(windows.mics.get(MIC)?.volume).toBe(56);
  await h.ungate();
  expect(windows.mics.get(MIC)?.volume).toBe(80);
  expect(await exists(record())).toBe(false);
});
test("bilgisayar aniden kapandıysa bir sonraki açılışta geri alınır", async () => {
  const first = helper();
  await first.route(HEADSET);
  await first.gate(MIC);
  await first.cut(24);
  windows.kill();
  await helper().repair();
  expect(windows.current).toBe("H");
  expect(windows.outputs.get("R")?.muted).toBe(false);
  expect(windows.mics.get(MIC)?.volume).toBe(80);
  expect(await exists(record())).toBe(false);
  // Kayıt yoksa yardımcı program hiç açılmaz.
  const { started } = windows;
  await helper().repair();
  expect(windows.started).toBe(started);
});
test("yardımcı açılamıyorsa kayıt silinmez; bozuk kayıt sorun çıkarmaz", async () => {
  await helper().route(HEADSET);
  windows.kill();
  await new WindowsHelper(dir, () => null).repair();
  expect(await exists(record())).toBe(true);
  await writeFile(record(), "{bozuk");
  await helper().repair();
  expect(windows.current).toBe("R");
});
test("önceki mod kapatılmadan yenisi başlarsa asıl çıkış unutulmaz", async () => {
  await helper().route(HEADSET);
  windows.kill();
  const next = helper();
  expect(await next.route(HEADSET)).toBeNull();
  expect(JSON.parse(await readFile(record(), "utf8"))).toEqual({ route: { via: "R", vol: 40, mute: "0", home: "H" } });
  await next.unroute();
  expect(windows.current).toBe("H");
  expect(windows.outputs.get("R")).toMatchObject({ volume: 40, muted: false });
});

test("gürültü engelleme: kısar, açar, kapatınca düzey aynen döner", async () => {
  const h = helper();
  expect(await h.gate("Yok")).toBe(false);
  expect(await h.gate(MIC)).toBe(true);
  expect(await h.cut(24)).toBe(24);
  expect(windows.mics.get(MIC)?.volume).toBe(56);
  // Ayar ekranı düzeyi okurken mikrofon açık kalmaz.
  expect(await h.mic(MIC)).toEqual({ volume: 80, muted: false });
  expect(windows.mics.get(MIC)?.volume).toBe(56);
  await h.ungate();
  expect(windows.mics.get(MIC)?.volume).toBe(80);
  expect(await exists(record())).toBe(false);
});
test("engelleme açıkken değiştirilen düzey korunur", async () => {
  const h = helper();
  await h.gate(MIC);
  await h.cut(24);
  expect(await h.mic(MIC, { volume: 65 })).toMatchObject({ volume: 65 });
  await h.cut(0);
  await h.ungate();
  expect(windows.mics.get(MIC)?.volume).toBe(65);
});
test("mikrofon kısıkken çıkarılırsa geri takılınca kısık kalmaz", async () => {
  const h = helper();
  await h.gate(MIC);
  await h.cut(24);
  const mic = windows.mics.get(MIC)!;
  windows.mics.delete(MIC);
  await h.ungate();
  expect(await exists(record())).toBe(true);
  windows.mics.set(MIC, mic);
  expect(await h.gate(MIC)).toBe(true);
  expect(mic.volume).toBe(80);
  await h.ungate();
  expect(mic.volume).toBe(80);
});
test("ses modu ve engelleme aynı anda kapanınca kayıt tamamen silinir", async () => {
  const h = helper();
  await h.route(HEADSET);
  await h.gate(MIC);
  await Promise.all([h.unroute(), h.ungate()]);
  expect(await exists(record())).toBe(false);
});
test("geçersiz değer Windows'a gitmez", async () => {
  const h = helper();
  await h.mic(MIC, { volume: 500 });
  expect(windows.mics.get(MIC)?.volume).toBe(100);
  await h.mic(MIC, { volume: Number.NaN });
  expect(windows.mics.get(MIC)?.volume).toBe(100);
  expect(await h.basic("speed", 99)).toBeNull();
  expect(windows.log.some((l) => l.startsWith("input"))).toBe(false);
});
test("takılıp kalan yardımcı kimseyi bekletmez, sonraki komut yenisini açar", async () => {
  const pipe = new HelperPipe(windows.launch, { start: 2000, answer: 150, rest: 0 });
  windows.frozen = true;
  expect(await Promise.all([pipe.ask("list|0"), pipe.ask("sync")])).toEqual(["err", "err"]);
  expect(pipe.open).toBe(false);
  windows.frozen = false;
  expect(await pipe.ask("list|0")).toMatch(/^ok/);
  expect(windows.started).toBe(2);
});
test("PowerShell açılamıyorsa bilgisayar boşuna yorulmaz, biraz sonra yeniden denenir", async () => {
  let tries = 0;
  const broken = new HelperPipe(
    () => {
      tries++;
      throw new Error("PowerShell yok");
    },
    { start: 2000, answer: 150, rest: 200 },
  );
  expect(await Promise.all([broken.ask("list|0"), broken.ask("sync")])).toEqual(["err", "err"]);
  expect(await broken.ask("front")).toBe("err");
  expect(tries).toBe(1);
  await new Promise((done) => setTimeout(done, 250));
  await broken.ask("front");
  expect(tries).toBe(2);
});
