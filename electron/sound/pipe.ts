import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { errorText } from "../../src/shared/errors";
import { helperScript } from "./helper-script";

/* Uygulama ile ses yardımcısı arasındaki boru: her satır bir soru, her cevap bir satır. */
export type Launch = (pipe: string) => ChildProcess | null;
/** Betik, uygulamanın kendi klasörüne yazılır ve gizli pencerede çalışır. */
export const powershell =
  (dir: string): Launch =>
  (pipe) => {
    if (process.platform !== "win32") return null;
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, "ses-yardimcisi.ps1");
    writeFileSync(file, helperScript, "utf8");
    return spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", file, pipe], { windowsHide: true, stdio: "ignore" });
  };
/** Yardımcıya ulaşılamadığında dönen cevap. */
export const FAILED = "err";
const START_LIMIT = 25_000;
const ANSWER_LIMIT = 15_000;
/** Açılamayan yardımcı bu süre boyunca yeniden denenmez: PowerShell'i engelli bilgisayar boşuna yorulmasın. */
const REST = 5000;
/** Boru kopunca yardımcı, değiştirdiklerini geri alıp kendi kapanır; bu sürede kapanmazsa takılmıştır. */
const CLOSE_LIMIT = 5000;

interface Link {
  process: ChildProcess;
  socket: Socket;
}
export class HelperPipe {
  private opening: Promise<Link> | null = null;
  private live: Link | null = null;
  private readonly waiting: ((line: string) => void)[] = [];
  private restUntil = 0;
  private count = 0;
  constructor(
    private readonly launch: Launch,
    private readonly limits = { start: START_LIMIT, answer: ANSWER_LIMIT, rest: REST },
  ) {}
  /** Yardımcı çalışıyor mu? */
  get open(): boolean {
    return this.live !== null;
  }
  /** Kaçıncı yardımcı çalışıyor; hiçbiri çalışmıyorsa 0. Yenisi, eskisinin Windows'ta ne değiştirdiğini bilmez. */
  get session(): number {
    return this.live ? this.count : 0;
  }
  /** Komutu yollar, cevabını döndürür. Hiç hata fırlatmaz: ulaşılamazsa "err" döner. */
  async ask(command: string): Promise<string> {
    if (!this.opening && Date.now() < this.restUntil) return FAILED;
    this.opening ??= this.connect();
    const { opening } = this;
    let link: Link;
    try {
      link = await opening;
    } catch (e) {
      if (this.opening === opening) {
        this.opening = null;
        this.restUntil = Date.now() + this.limits.rest;
        console.error("Ses yardımcısı:", errorText(e));
      }
      return FAILED;
    }
    return new Promise((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const answer = (line: string): void => {
        clearTimeout(timer);
        resolve(line);
      };
      // Takılıp kalan yardımcı kapatılır; bir sonraki komut yenisini açar.
      timer = setTimeout(() => this.drop(link), this.limits.answer);
      this.waiting.push(answer);
      link.socket.write(`${command}\n`);
    });
  }
  /** Bağlantı koptu: bekleyen bütün sorular "err" cevabını alır. */
  private drop(link: Link): void {
    if (this.live !== link) return;
    this.live = null;
    this.opening = null;
    link.socket.destroy();
    setTimeout(() => link.process.kill(), CLOSE_LIMIT).unref();
    for (const answer of this.waiting.splice(0)) answer(FAILED);
  }
  private connect(): Promise<Link> {
    return new Promise((resolve, reject) => {
      const name = `kokpit-${randomUUID()}`;
      const server: Server = createServer();
      let child: ChildProcess | null = null;
      let settled = false;
      const finish = (): boolean => {
        if (settled) return false;
        settled = true;
        clearTimeout(timer);
        server.close();
        return true;
      };
      const fail = (why: string): void => {
        if (!finish()) return;
        child?.kill();
        reject(new Error(why));
      };
      const timer = setTimeout(() => fail("başlamadı"), this.limits.start);
      server.once("error", () => fail("boru açılamadı"));
      server.once("connection", (socket) => {
        const process = child;
        if (!process) return;
        const link: Link = { process, socket };
        let rest = "";
        let ready = false;
        socket.setEncoding("utf8");
        socket.on("data", (part: string) => {
          const lines = (rest + part).split("\n");
          rest = lines.pop() ?? "";
          for (const line of lines) {
            if (ready) {
              this.waiting.shift()?.(line.trim());
              continue;
            }
            // İlk satır "ready": yardımcı hazır.
            ready = true;
            if (!finish()) return;
            this.live = link;
            this.count++;
            resolve(link);
          }
        });
        const lost = (): void => {
          fail("bağlantı koptu");
          this.drop(link);
        };
        socket.on("error", lost);
        socket.on("close", lost);
      });
      server.listen(process.platform === "win32" ? `\\\\.\\pipe\\${name}` : path.join(tmpdir(), name), () => {
        try {
          child = this.launch(name);
        } catch (e) {
          fail(errorText(e));
          return;
        }
        if (!child) {
          fail("yalnızca Windows'ta çalışır");
          return;
        }
        child.on("error", () => fail("PowerShell açılamadı"));
        child.on("exit", () => fail("başlamadan kapandı"));
      });
    });
  }
}
