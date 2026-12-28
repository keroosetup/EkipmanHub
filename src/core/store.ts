import { madName } from "./madlions";
import { lang, saveLang, tx, type Lang } from "./dil";
import { create } from "zustand";
import { DEMO_KEYBOARD, DEMO_MOUSE } from "../adapters/demo";
import { resolveDriver } from "../adapters/registry";
import { remember, type KnownDevice } from "./known";
import { siteFor, type Site } from "./sites";
import type { BasicKey, BasicState } from "./basic";
import { audioDevices, ghostKey, groupDevices, isLaptop, micDevices, notGearName, sharedId, typed } from "./enumeration";
import type { UpdateState } from "./release";
import { ensureAudio, rest, startEngine } from "./engine";
import { keyId } from "./keys";
import { parseProfile, profileFits, type Profile } from "./profiles";
import { ATK_FAMILY, BRANDS, brandIn } from "./catalog";
import { liveName, settleBrand } from "./identity";
import { answers } from "./print";
import { trouble } from "./log";
import { sameBrand, shortTitle, type Product, versionOf } from "./products";
import { batteries, LowBattery, type Battery } from "./battery";
import { KEYBOARD_SETTINGS, MOUSE_SETTINGS, same, type Setting } from "./settings";
import type { Category, KeyboardClient, KeyboardState, KeySetting, LightingState, Macro, MouseClient, MouseState, Peripheral, RawHid, RapidTrigger } from "./types";

declare global {
  interface Window { uph?: { theme(t: string): void; basic(key?: BasicKey, value?: number): Promise<BasicState | null>; listHid(): Promise<{ devices: RawHid[]; error: string | null }>; onHidChanged(fn: (l: RawHid[]) => void): void; mic(name: string, change?: { volume?: number; muted?: boolean }): Promise<{ volume: number; muted: boolean } | null>; soundStart(headset: string): Promise<string | null>; soundStop(restore: boolean): Promise<void>; onSoundInfo(fn: (state: string) => void): void; onSoundEnd(fn: (silent: boolean) => void): void; watchFront(on: boolean): Promise<void>; onFront(fn: (app: string) => void): void; openApps(): Promise<{ app: string; title: string }[]>; battery(list: Battery[], low: Battery[]): void; gate(name: string | null): Promise<boolean>; cut(db: number): Promise<number | null>; login(on?: boolean): Promise<boolean>; saveFile(name: string, text: string): Promise<string | null>; report(text: string): Promise<boolean>; openFile(): Promise<string | null>; products(): Promise<Product[]>; productImage(url: string, width: number): Promise<string | null>; updateInfo(): Promise<{ version: string; now: UpdateState; store: boolean }>; updateCheck(): Promise<UpdateState>; updateApply(): Promise<void>; onUpdate(fn: (s: UpdateState) => void): void; ready(): void; onProducts(fn: (l: Product[]) => void): void; cutLoad(): Promise<Record<string, string>>; cutSave(key: string, data?: string): Promise<void>; cutGet(key: string): Promise<string | null>; photoModel(fine?: boolean): Promise<{ net: Uint8Array; fine?: Uint8Array; wasm: Uint8Array } | null>; siteDownload(key: string): Promise<void>; siteOpen(key: string, d: { vendorId: number; productId: number }): Promise<boolean>; sitePlace(box: { x: number; y: number; width: number; height: number; shown: boolean }): void; siteReload(): void; language(l: string): void; reload(): void; siteClose(): void; onSite(fn: (s: { key: string; state: "loading" | "ready" | "error" | "no-device" }) => void): () => void } }
}

export type Outcome = { state: "busy" } | { state: "verified"; /** Cihaz geri bildirmiyor: yazıldı ama okunup karşılaştırılamadı. */ blind?: true } | { state: "mismatch"; got: string; note?: string } | { state: "error"; message: string };
export interface LiveSession {
  kind: "mouse" | "keyboard" | "none";
  client: MouseClient | KeyboardClient | null;
  status: MouseState | KeyboardState | null;
  keys: Record<string, KeySetting>;
  loading: boolean; error: string | null;
  outcomes: Record<string, Outcome>;
  /** Bağlandığı andaki ayarlar; "ilk haline döndür" bunu kullanır. */
  original: Profile | null;
}
export interface CustomDevice { vendorId: number; productId: number; name: string; brandId: string | null; category: Category; /** Cevabın verildiği cihazın parmak izi: aynı numaralı başka ürüne uygulanmaz. */ print?: string; photo?: Product }
export type View = { page: "device"; id: string } | { page: "tests" } | { page: "catalog" } | { page: "macros" } | { page: "home" };

const load = <T,>(key: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(key) ?? "") as T; } catch { return fallback; } };
const save = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* depolama yok */ } };

interface State {
  raw: RawHid[]; audio: Peripheral[]; showDemo: boolean; custom: CustomDevice[]; /** Kullanıcının "bu aslında mouse" düzeltmesi. */ kinds: Record<string, "mouse" | "keyboard">; scanError: string | null; scanned: boolean;
  products: Product[]; picks: Record<string, Product>; colors: Record<string, string>; hidden: string[]; showUnknown: boolean;
  /** Bu bilgisayara bugüne kadar takılan klavye, mouse ve kulaklıklar. */
  known: readonly KnownDevice[];
  /** Üretici sayfası açıkken cihaz ona bırakılır; menuOpen: üst menü sayfanın altında kalmasın. */
  site: string | null; menuOpen: boolean;
  /** Kullanıcı güncellemeyi başlattı: iniş ilerlemesi üstteki şeritte görünür. */
  updating: boolean;
  /** Uygulamanın sürümü ve güncelleme durumu. */
  version: string; /** Microsoft Store'dan kuruldu: güncelleme ve açılışta başlatma Windows'a aittir. */ fromStore: boolean; update: UpdateState;
  batteryAlert: boolean; tabs: string[]; photos: Record<string, string>;
  view: View; sessions: Record<string, LiveSession>; profiles: Profile[]; macros: Macro[]; notice: { text: string; tone: "ok" | "bad" } | null;
}
export const useHub = create<State>(() => ({
  raw: [], audio: [], showDemo: load("uph.demo", true), custom: load("uph.custom", []), kinds: load("uph.kinds", {}), scanError: null, scanned: false,
  products: [], picks: load("uph.picks", {}), colors: load("uph.colors", {}), hidden: load("uph.hidden", []), showUnknown: load("uph.unknown", false),
  known: load<KnownDevice[]>("uph.known", []).filter((k) => !notGearName(k.name) && !ghostKey(k.key)), site: null, menuOpen: false, version: "", fromStore: false, updating: false, update: { state: "idle" },
  batteryAlert: load("uph.pil", true), tabs: [], photos: load("uph.photos", {}),
  view: { page: "home" }, sessions: {}, profiles: load("uph.profiles", []), macros: load("uph.macros", []), notice: null,
}));
const { setState: set, getState: get } = useHub;

export function allDevices(s: Pick<State, "raw" | "audio" | "showDemo" | "custom"> & Partial<Pick<State, "sessions" | "kinds">>): Peripheral[] {
  const hid = groupDevices(s.raw);
  // Aynı USB ses aygıtı hem HID hem ses listesinde olabilir; tek kayıt göster.
  for (const a of s.audio) {
    const twin = hid.find((h) => h.vendorId === a.vendorId && h.productId === a.productId);
    if (twin && a.category === "mic") hid.splice(hid.indexOf(twin), 1);
    if (twin && a.category !== "mic") Object.assign(twin, { category: "audio", audioMatch: a.audioMatch }, a.brandId && !twin.brandId ? { name: a.name, brandId: a.brandId, transport: a.transport } : {}); else hid.push(a.loose && isLaptop(s.raw) ? { ...a, internal: true } : a);
  }
  const pointing = (k: string) => k === "mouse" || k === "keyboard";
  // Hem klavye hem mouse arayüzü olan tanınmayan cihaz: mouse zaten belliyse bu klavyedir, klavye belliyse mouse.
  const sure = (d: Peripheral) => pointing(d.category) && !d.unsure;
  for (const d of hid) if (d.unsure) { const m = hid.some((x) => sure(x) && x.category === "mouse"), k = hid.some((x) => sure(x) && x.category === "keyboard"); if (m !== k) d.category = m ? "keyboard" : "mouse"; }
  for (const d of hid) {
    const c = s.custom.find((x) => answers(x, d)), was = d.brandId;
    // Mouse alıcıları klavye arayüzü de bildirir; bağlanan sürücü türü kesin bilir.
    const x = s.sessions?.[d.id], fixed = s.kinds?.[`${d.vendorId}:${d.productId}`];
    if (x?.client && pointing(x.kind) && pointing(d.category) && !typed(d)) d.category = x.kind as "mouse" | "keyboard";
    settleBrand(d, x?.client ? x.status?.name : null);
    if (c) {
      // Başka markanın sürücüsü, aynı çipi kullanan bu cihaza bağlanmaz.
      if (was && c.brandId !== was && !(ATK_FAMILY.includes(was) && ATK_FAMILY.includes(c.brandId ?? ""))) d.other = true;
      Object.assign(d, { name: c.name, brandId: c.brandId, category: c.category, chosen: true, photo: c.photo }); delete d.maybe; delete d.doubt;
    }
    if (fixed && pointing(d.category)) d.category = fixed;
  }
  return s.showDemo ? [...hid, DEMO_MOUSE, DEMO_KEYBOARD] : hid;
}

let noticeTimer: ReturnType<typeof setTimeout> | undefined;
export function notify(text: string, tone: "ok" | "bad" = "ok") {
  if (tone === "bad") trouble("Bildirim", text);
  clearTimeout(noticeTimer);
  set({ notice: { text: tx(text), tone } });
  noticeTimer = setTimeout(() => set({ notice: null }), 5000);
}
const patch = (id: string, change: Partial<LiveSession>) => set((s) => (s.sessions[id] ? { sessions: { ...s.sessions, [id]: { ...s.sessions[id]!, ...change } } } : s));
const outcome = (id: string, key: string, o: Outcome) => { if (o.state === "error") trouble(`Ayar ${key}`, o.message); const x = get().sessions[id]; if (x) patch(id, { outcomes: { ...x.outcomes, [key]: o } }); };

/** Cihaza giden işlemler sırayla çalışır: yarım kalmış iki yazma üst üste binmez. */
const queues = new Map<string, Promise<unknown>>();
function serial<T>(id: string, job: () => Promise<T>): Promise<T> {
  const next = (queues.get(id) ?? Promise.resolve()).then(job, job);
  queues.set(id, next.catch(() => undefined));
  return next;
}
const text = (e: unknown) => (e instanceof Error ? e.message : String(e));
const settingsOf = (x: LiveSession) => (x.kind === "mouse" ? MOUSE_SETTINGS : KEYBOARD_SETTINGS) as unknown as Record<string, Setting<unknown, unknown>>;

export function openDevice(id: string) {
  set((s) => ({ view: { page: "device", id }, tabs: s.tabs.includes(id) ? s.tabs : [...s.tabs, id] }));
  void connect(id, !!get().sessions[id]?.error);
}

/** Cihazın üretici sayfası; kullanıcı modeli listeden seçtiyse onun markası geçerlidir. */
export function deviceSite(d: Peripheral, pick: Product | undefined): Site | null {
  if (d.demo) return null;
  const chosen = pick ? BRANDS.find((b) => sameBrand(pick, b.name))?.id ?? null : null, id = d.brandId ?? chosen ?? (d.category === "mouse" ? d.maybe?.[0] : null) ?? null;
  const name = d.maybe && !chosen ? `${BRANDS.find((b) => b.id === id)?.name ?? ""} mouse` : d.name;
  return siteFor(id, d.category, id === "fgg-madlions" ? madName(d.vendorId, d.productId) ?? "" : `${name} ${pick?.title ?? ""}`);
}
/** Kimliğinden markası belli olan cihaza başka markanın modeli verilemez: RS7 takılıyken W65, VXE R1 takılıyken ATK A9 seçili kalmasın. */
export function pickFits(d: Pick<Peripheral, "brandId"> & Partial<Peripheral>, p: Product): boolean {
  if (!d.brandId) return sharedId(d) || !d.maybe || d.maybe.some((id) => { const b = BRANDS.find((x) => x.id === id); return !!b && sameBrand(p, b.name); });
  const own = BRANDS.find((x) => x.id === d.brandId), said = brandIn(p.title);
  if (!own) return true;
  // MAD68 ile MAD68 V2'nin numarası ayrıdır: önceden seçilmiş öteki sürüm geçerli sayılmaz.
  if (own.id === "fgg-madlions") { const n = madName(d.vendorId ?? 0, d.productId ?? 0); if (n && versionOf(n) !== versionOf(p.title)) return false; }
  // ATK mağazası VXE ve VGN'i de satar ("ATK VXE MAD R"): başlıkta geçen marka esas alınır.
  if (ATK_FAMILY.includes(own.id) && said && ATK_FAMILY.includes(said.id)) return own.match.test(p.title) || (said.id === "atk" && !ATK_FAMILY.some((id) => id !== "atk" && BRANDS.find((x) => x.id === id)!.match.test(p.title)) && own.id === "atk");
  return sameBrand(p, own.name) || said?.id === own.id;
}
function dropWrongPicks(devices: readonly Peripheral[]) {
  const picks = { ...get().picks }, bad = devices.map((d) => [d, `${d.vendorId}:${d.productId}`] as const).filter(([d, k]) => picks[k] && !pickFits(d, picks[k]!));
  if (!bad.length) return;
  for (const [, k] of bad) delete picks[k];
  save("uph.picks", picks); set({ picks });
}
/** Üretici sayfası cihazla konuşurken uygulama aradan çekilir, kapanınca yeniden bağlanır. Yarım kalmış bağlanma varsa bitmesi beklenir. */
export async function setSite(id: string | null) {
  const before = get().site; if (before === id) return;
  set({ site: id });
  if (id) { const wait = opening.get(id); if (wait) await Promise.race([wait, new Promise((r) => setTimeout(r, 4000))]); const x = get().sessions[id]; if (x) { await serial(id, async () => { await x.client?.close().catch(() => undefined); }); set((s) => { const sessions = { ...s.sessions }; delete sessions[id]; return { sessions }; }); } }
  if (before) void connect(before);
}

export const closeTab = (id: string) => set((s) => ({ tabs: s.tabs.filter((t) => t !== id), view: s.view.page === "device" && s.view.id === id ? { page: "home" } : s.view }));
/** Cihaz görselini saklar; yer yetmezse eskisini koruyup false döner. */
export function setPhoto(key: string, data: string | null): boolean {
  const photos = { ...get().photos };
  if (data) photos[key] = data; else delete photos[key];
  try { localStorage.setItem("uph.photos", JSON.stringify(photos)); } catch { return false; }
  set({ photos });
  return true;
}

const opening = new Map<string, Promise<void>>();
export function connect(id: string, again = false): Promise<void> {
  const device = allDevices(get()).find((d) => d.id === id);
  if (!device || opening.has(id) || get().site === id || (get().sessions[id] && !again)) return Promise.resolve();
  if (deviceSite(device, get().picks[`${device.vendorId}:${device.productId}`])?.first) return Promise.resolve();
  const job = link(id, device).finally(() => {
    opening.delete(id);
    // Bağlanırken çıkarılıp yeniden takıldıysa baştan bağlanılır.
    if (!get().sessions[id] && get().site !== id && allDevices(get()).some((d) => d.id === id)) void connect(id);
  });
  opening.set(id, job); return job;
}
async function link(id: string, device: Peripheral) {
  const old = get().sessions[id]?.client;
  // Süren bir yazma varsa bitmesi beklenir; yazmanın ortasında bağlantı kesilmez.
  if (old) await serial(id, () => old.close().catch(() => undefined));
  set((s) => ({ sessions: { ...s.sessions, [id]: { kind: "none", client: null, status: null, keys: {}, loading: true, error: null, outcomes: {}, original: null } } }));
  let session: Awaited<ReturnType<typeof resolveDriver>> = null;
  /** Cihaz bu arada çıkarıldı veya üreticinin sayfasına bırakıldı: açılan bağlantı ortada kalmaz. */
  const left = async () => { if (get().sessions[id] && get().site !== id) return false; await session?.client.close().catch(() => undefined); return true; };
  try {
    const chosen = get().picks[`${device.vendorId}:${device.productId}`], known = chosen ? { ...device, name: `${device.name} ${chosen.title}`, brandId: device.brandId ?? BRANDS.find((b) => sameBrand(chosen, b.name))?.id ?? null } : device;
    session = await resolveDriver(known);
    // Cihaz yeni takıldığında yapılandırma arayüzü birkaç yüz ms geç açılabiliyor.
    for (let i = 0; !session && i < 3 && !device.demo && (device.category === "mouse" || device.category === "keyboard") && typeof navigator !== "undefined" && navigator.hid; i++) { await new Promise((r) => setTimeout(r, 700)); session = await resolveDriver(known); }
    if (await left()) return patch(id, { loading: false });
    if (!session) return patch(id, { loading: false });
    let status: Awaited<ReturnType<typeof session.client.readStatus>>;
    try { await session.client.open?.(); status = await session.client.readStatus(); } catch (e) {
      // Ortak alıcıda tür yanlış tahmin edilmiş olabilir: kullanıcı seçmediyse öteki türün sürücüsü de denenir.
      if (!device.unsure || get().kinds[`${device.vendorId}:${device.productId}`]) throw e;
      await session.client.close().catch(() => undefined);
      const other = await resolveDriver({ ...known, category: device.category === "mouse" ? "keyboard" : "mouse" }); if (!other || other.kind === session.kind) throw e;
      session = other; await session.client.open?.(); status = await session.client.readStatus();
    }
    if (await left()) return patch(id, { loading: false });
    patch(id, { kind: session.kind, client: session.client, status });
    // Marka şimdi kesinleşti: önceden seçilmiş başka markanın modeli kartta kalmaz.
    dropWrongPicks(allDevices(get()).filter((d) => d.id === id));
    if (session.kind === "keyboard") await loadKeys(id).catch((e) => outcome(id, "keys", { state: "error", message: tx("Tuş ayarları okunamadı: {0}", text(e)) }));
    patch(id, { loading: false, original: snapshot(id, tx("İlk hali")) });
  } catch (e) {
    // Uyuyan mouse 15 saniyede bir yeniden denenir: yanıt vermeyen bağlantı kapatılmazsa her denemede bir tane daha birikir.
    await session?.client.close().catch(() => undefined);
    trouble(`Bağlanma ${device.name}`, text(e));
    patch(id, { client: null, loading: false, error: text(e) });
  }
}

async function loadKeys(id: string) {
  const x = get().sessions[id];
  const client = x?.client as KeyboardClient | null, matrix = (x?.status as KeyboardState | null)?.matrix;
  if (client?.readKeys && matrix) return patch(id, { keys: await client.readKeys() });
  if (!client?.readKey || !matrix) return;
  const keys: Record<string, KeySetting> = {};
  for (let r = 0; r < matrix.length; r++) for (let c = 0; c < matrix[r]!.length; c++) if (matrix[r]![c]) keys[keyId(r, c)] = await client.readKey(r, c);
  patch(id, { keys });
}

/** Tek ayarı yazar, cihazdan geri okur ve yalnızca okunan değer eşleşirse "doğrulandı" der. */
const turns = new Map<string, number>();
export function applySetting(id: string, key: string, value: unknown): Promise<boolean> {
  outcome(id, key, { state: "busy" });
  const lane = `${id} ${key}`, turn = (turns.get(lane) ?? 0) + 1; turns.set(lane, turn); if (key === "light") previews.get(id)?.next.splice(0);
  return serial(id, async () => {
    const x = get().sessions[id];
    const s = x && settingsOf(x)[key];
    // Sırada beklerken aynı ayarın daha yenisi geldiyse ara değer cihaza hiç gitmez.
    if (s?.latest && turns.get(lane) !== turn) return true;
    if (!x?.client || !x.status || !s) return false;
    try {
      if (!s.can(x.client, x.status)) throw new Error(tx("Bu cihaz bu ayarı desteklemiyor."));
      const problem = s.check(value, x.status);
      if (problem) throw new Error(problem);
      await s.write(x.client, value, x.status);
      const status = (await (s.refresh ? s.refresh(x.client, x.status) : x.client.readStatus())) as MouseState | KeyboardState;
      patch(id, { status });
      const got = s.read(status);
      const ok = s.equal && value && got ? s.equal(value, got) : same(key === "buttons" ? { ...(s.read(x.status) as object), ...(value as object) } : value, got);
      outcome(id, key, ok ? { state: "verified", ...((Array.isArray(got) ? got.some((g) => (g as { blind?: boolean })?.blind) : (got as { blind?: boolean } | null)?.blind) ? { blind: true as const } : {}) } : { state: "mismatch", got: typeof got === "object" ? tx("farklı") : String(got), note: (got != null && s.explain?.(value, got)) || undefined });
      return ok;
    } catch (e) {
      outcome(id, key, { state: "error", message: text(e) });
      await x.client.readStatus().then((status) => patch(id, { status })).catch(() => undefined);
      return false;
    }
  });
}

/** Alıcının ekran resimleri: gönderirken araya başka komut girmesin diye cihazın kendi sırasında çalışır. */
export const dongleImages = <T,>(id: string, job: (c: MouseClient) => Promise<T>): Promise<T> => serial(id, async () => { const c = get().sessions[id]?.client as MouseClient | null; if (!c) throw new Error(tx("Mouse'a ulaşılamıyor. Hareket ettirip yeniden dene.")); return job(c); });

/** Renk veya parlaklık sürüklenirken klavyede anında gösterir. Aradaki adımlar atlanır, cihaz hep son değere yetişir. */
const previews = new Map<string, { next: LightingState[]; busy: boolean }>();
export function previewLight(id: string, light: LightingState): void {
  const p = previews.get(id) ?? { next: [], busy: false }; previews.set(id, p); p.next = [light]; if (p.busy) return; p.busy = true;
  void serial(id, async () => { for (let l = p.next.pop(); l; l = p.next.pop()) await (get().sessions[id]?.client as KeyboardClient | null)?.previewLight?.(l); }).catch(() => undefined).finally(() => { p.busy = false; const l = p.next.pop(); if (l) previewLight(id, l); });
}

export interface KeyChange { travel?: number; rt?: RapidTrigger; color?: string }
export function applyKeys(id: string, ids: readonly string[], change: KeyChange | ((id: string) => KeyChange)): Promise<boolean> {
  outcome(id, "keys", { state: "busy" });
  return serial(id, async () => {
    const x = get().sessions[id];
    const client = x?.client as KeyboardClient | null;
    if (!x || !(client?.readKey || client?.readKeys)) return false;
    const limits = x.status as KeyboardState;
    const keys = { ...x.keys };
    let wrong = 0;
    const inside = (n: number, l: { min: number; max: number }) => n >= l.min - 1e-9 && n <= l.max + 1e-9;
    const check = (v: KeyChange) => {
      if (v.travel != null && !inside(v.travel, limits.travelLimits)) throw new Error(tx("Tetiklenme {0} ile {1} mm arasında olmalı.", limits.travelLimits.min, limits.travelLimits.max));
      if (v.rt?.enabled && !(inside(v.rt.press, limits.rtLimits) && inside(v.rt.release, limits.rtLimits))) throw new Error(tx("Rapid trigger {0} ile {1} mm arasında olmalı.", limits.rtLimits.min, limits.rtLimits.max));
    };
    // Rapid trigger kapalıyken mesafelerin önemi yoktur.
    const rtSame = (a: RapidTrigger, b: RapidTrigger) => a.enabled === b.enabled && (!a.enabled || (Math.abs(a.press - b.press) < 0.0051 && Math.abs(a.release - b.release) < 0.0051));
    const differs = (v: KeyChange, got: KeySetting) => (v.travel != null && Math.abs(v.travel - got.travel) > 0.0051) || (!!v.rt && !rtSame(v.rt, got.rt));
    try {
      if (client.readKeys && client.writeKeys) {
        const list = ids.filter((k) => keys[k]).map((k) => { const v = typeof change === "function" ? change(k) : change; check(v); return { id: k, travel: v.travel, rt: limits.rtMode === "none" ? undefined : v.rt }; });
        await client.writeKeys(list);
        const now = await client.readKeys();
        wrong = list.filter((v) => !now[v.id] || differs(v, now[v.id]!)).length;
        patch(id, { keys: now });
        outcome(id, "keys", wrong ? { state: "mismatch", got: tx("{0} tuşta farklı", wrong) } : { state: "verified" });
        return wrong === 0;
      }
      if (!client.readKey) return false;
      for (const k of ids) {
        if (!keys[k]) continue;
        const [r, c] = k.split(":").map(Number) as [number, number];
        const v = typeof change === "function" ? change(k) : change;
        check(v);
        if (v.travel != null && client.setKeyTravel) await client.setKeyTravel(r, c, v.travel);
        if (v.rt && client.setKeyRapidTrigger) await client.setKeyRapidTrigger(r, c, v.rt);
        if (v.color && client.setKeyColor) await client.setKeyColor(r, c, v.color);
        const got = await client.readKey(r, c);
        keys[k] = got;
        if (differs(v, got)) wrong++;
      }
      patch(id, { keys });
      outcome(id, "keys", wrong ? { state: "mismatch", got: tx("{0} tuşta farklı", wrong) } : { state: "verified" });
      return wrong === 0;
    } catch (e) {
      patch(id, { keys });
      outcome(id, "keys", { state: "error", message: text(e) });
      return false;
    }
  });
}

export function snapshot(id: string, name: string): Profile | null {
  const x = get().sessions[id], d = allDevices(get()).find((v) => v.id === id);
  if (!x?.client || !x.status || !d) return null;
  const settings: Record<string, unknown> = {};
  for (const [key, s] of Object.entries(settingsOf(x))) if (s.can(x.client, x.status)) settings[key] = structuredClone(s.read(x.status));
  return {
    format: "uph-profile", version: 1, id: crypto.randomUUID(), name, createdAt: new Date().toISOString(),
    device: { name: d.name, vendorId: d.vendorId, productId: d.productId, category: d.category }, settings,
    ...(Object.keys(x.keys).length ? { keys: structuredClone(x.keys) } : {}),
  };
}

export async function applyProfile(id: string, profile: Profile): Promise<{ done: number; failed: string[] }> {
  const x = get().sessions[id], d = allDevices(get()).find((v) => v.id === id);
  if (!x?.client || !d) throw new Error(tx("Cihaz bağlı değil."));
  if (!profileFits(profile, d)) throw new Error(tx("Bu profil \"{0}\" için. Başka modele uygulanmaz.", profile.device.name));
  const defs = settingsOf(x), failed: string[] = [];
  let done = 0;
  for (const [key, value] of Object.entries(profile.settings)) {
    const now = get().sessions[id], s = defs[key]; if (!now?.client || !now.status) throw new Error(tx("Cihaz bağlı değil."));
    if (!s || value == null || !s.can(now.client, now.status)) continue;
    if (same(s.read(now.status), value)) { done++; continue; }
    if (await applySetting(id, key, value)) done++; else failed.push(s.label);
  }
  if (profile.keys) {
    const now = get().sessions[id]?.keys ?? {}, changed = Object.keys(profile.keys).filter((k) => now[k] && !same(now[k], profile.keys![k]));
    if (changed.length) { if (await applyKeys(id, changed, (k) => profile.keys![k]!)) done++; else failed.push(tx("Tuş ayarları")); }
  }
  return { done, failed };
}

export const saveProfiles = (profiles: Profile[]) => { save("uph.profiles", profiles); set({ profiles }); };
export const saveMacros = (macros: Macro[]) => { save("uph.macros", macros); set({ macros }); };
export const setDemo = (showDemo: boolean) => { save("uph.demo", showDemo); set((s) => ({ showDemo, view: !showDemo && s.view.page === "device" && s.view.id.startsWith("demo:") ? { page: "home" } : s.view })); };
export function setKind(d: Peripheral, kind: "mouse" | "keyboard") { const kinds = { ...get().kinds, [`${d.vendorId}:${d.productId}`]: kind }; save("uph.kinds", kinds); set({ kinds }); void connect(d.id, true); }
export function saveCustom(c: CustomDevice) {
  const custom = [...get().custom.filter((x) => !answers(x, c)), c];
  save("uph.custom", custom); set({ custom });
}
/** "Bu hangisi?" cevabı: cihaz bu bilgisayarda artık bu adla tanınır ve gerekirse doğru sürücüyle yeniden bağlanır. */
export function answer(device: Peripheral, name: string, brandId: string | null, photo?: Product) {
  const key = `${device.vendorId}:${device.productId}`; if (get().picks[key]) setPick(key, null);
  saveCustom({ vendorId: device.vendorId, productId: device.productId, name, brandId, category: device.category, ...(device.print ? { print: device.print } : {}), ...(photo ? { photo } : {}) });
  if (get().sessions[device.id]) void connect(device.id, true);
}
export function forgetAnswer(device: Peripheral) {
  const custom = get().custom.filter((x) => !answers(x, device)); save("uph.custom", custom); set({ custom });
  if (get().sessions[device.id]) void connect(device.id, true);
}
export const saveText = async (name: string, text: string): Promise<boolean> => !!(await window.uph?.saveFile(name, text));
export async function exportJson(name: string, value: unknown): Promise<boolean> {
  return !!(await window.uph?.saveFile(name, JSON.stringify(value, null, 2)));
}
export async function importProfile(): Promise<Profile | null> {
  const t = await window.uph?.openFile();
  return t ? parseProfile(t) : null;
}

/** Takma-çıkarma: listeden düşen cihazın oturumu kapanır, tekrar takılınca baştan okunur. */
function onList(raw: RawHid[]) {
  const before = new Set(allDevices(get()).map((d) => d.id));
  set({ raw, scanned: true });
  dropWrongPicks(allDevices(get()));
  const now = allDevices(get()), ids = new Set(now.map((d) => d.id));
  const sessions = { ...get().sessions };
  for (const id of Object.keys(sessions)) if (!ids.has(id) && !id.startsWith("demo:")) { void sessions[id]!.client?.close().catch(() => undefined); delete sessions[id]; queues.delete(id); }
  set({ sessions });
  const v = get().view;
  if (v.page === "device" && ids.has(v.id) && !before.has(v.id)) void connect(v.id);
  // Modeli ve pili ana sayfada gösterebilmek için takılan cihaz hemen okunur (yalnızca okuma).
  for (const d of now) if (!d.demo && (d.category === "mouse" || d.category === "keyboard")) void connect(d.id);
}

/** Kullanıcının elle seçtiği ürün; otomatik eşleşmenin önüne geçer. */
export function setPick(key: string, product: Product | null) { const picks = { ...get().picks }; if (product) picks[key] = product; else delete picks[key]; const colors = { ...get().colors }; delete colors[key]; save("uph.picks", picks); save("uph.colors", colors); set({ picks, colors });
  // Marka seçilince sürücüsü bulunabilen cihaz yeniden denenir (adını söylemeyen Rampage mouse'ları gibi).
  if (product) for (const d of allDevices(get())) if (`${d.vendorId}:${d.productId}` === key && ["mouse", "keyboard"].includes(d.category) && (!get().sessions[d.id]?.client || d.vendorId === 0x30fa)) void connect(d.id, true);
}
export function setColor(key: string, color: string) { const colors = { ...get().colors, [key]: color }; save("uph.colors", colors); set({ colors }); }
export function setHidden(hidden: string[]) { save("uph.hidden", hidden); set({ hidden }); }
export const setShowUnknown = (showUnknown: boolean) => { save("uph.unknown", showUnknown); set({ showUnknown }); };
/** Hawk, Quantum gibi markaların bir kısmı USB'de yalnızca "Gaming Keyboard" der; onlar da görünsün ki markası yazılabilsin. */
const looksGaming = (d: Peripheral) => (d.category === "keyboard" || d.category === "mouse") && /gaming|gamer|mechanical|mekanik|optical mouse/i.test(`${d.manufacturer} ${d.name}`);
/** Ana sayfa: klavye, mouse, kulaklık ve mikrofon. Tanınmayan klavye (mouse) yalnızca tanınan bir klavye (mouse) yokken görünür; markası oradan yazılır. */
export function mainDevices(all: Peripheral[], s: Pick<State, "sessions" | "showUnknown" | "picks" | "custom">): Peripheral[] {
  // Dizüstünün kendi hoparlörü ve mikrofonu takılı ürün değildir. Girişe takılan kulaklığın modeli seçildiyse kart kalır.
  const devices = all.filter((d) => !d.internal || s.showUnknown || !!s.picks[`${d.vendorId}:${d.productId}`]);
  const known = devices.filter((d) => ["keyboard", "mouse", "audio", "mic"].includes(d.category) && (d.demo || d.category === "audio" || d.category === "mic" || looksGaming(d) || s.showUnknown || !!d.brandId || !!d.maybe || !!s.sessions[d.id]?.client || !!s.picks[`${d.vendorId}:${d.productId}`] || !!d.chosen));
  return devices.filter((d) => known.includes(d) || ((d.category === "keyboard" || d.category === "mouse") && !known.some((k) => !k.demo && k.category === d.category)));
}
export async function loadProducts() { if (!window.uph) return; let first = () => {}; const soon = new Promise<void>((done) => { first = done; }); window.uph.onProducts((products) => { set({ products }); first(); }); void window.uph.products().then((products) => { if (products.length) set({ products }); first(); }).catch(() => first()); await soon; }

export const forgetKnown = (key: string) => { const known = get().known.filter((k) => k.key !== key); save("uph.known", known); set({ known }); };
function record() {
  // Yanıt vermeyen (uyuyan) cihazın önceden okunmuş adı, alıcının genel adıyla ezilmez.
  const asleep = (d: Peripheral) => {
    const x = s.sessions[d.id], waiting = !x || x.loading || !!x.error;
    if (!waiting || (d.category !== "mouse" && d.category !== "keyboard") || d.chosen || deviceSite(d, undefined)?.first) return undefined;
    return s.known.find((k) => k.key === `${d.vendorId}:${d.productId}`)?.name;
  };
  const s = get(), on = mainDevices(allDevices({ ...s, showDemo: false }), s).filter((d) => !s.hidden.includes(d.id));
  const known = remember(s.known, on.map((device) => { const pick = s.picks[`${device.vendorId}:${device.productId}`]; return { device, pick: pick ?? device.photo, name: pick ? shortTitle(pick) : s.sessions[device.id]?.status ? liveName(device, s.sessions[device.id]!.status!.name) : asleep(device) ?? device.name }; }), Date.now());
  if (known !== s.known) { save("uph.known", known); set({ known }); }
}

/** Pil: simgede gösterilir, 10 dakikada bir yalnızca okunur. */
const lowBattery = new LowBattery(); let shownBattery = "";
function showBattery() {
  const s = get(), list = batteries(allDevices({ ...s, showDemo: false }), s.sessions, (d) => { const p = s.picks[`${d.vendorId}:${d.productId}`]; return p ? shortTitle(p) : liveName(d, s.sessions[d.id]?.status?.name); }), sign = JSON.stringify(list);
  if (sign === shownBattery) return; shownBattery = sign; const low = lowBattery.feed(list); window.uph?.battery(list, s.batteryAlert ? low : []);
}
async function readBatteries() {
  for (const [id, x] of Object.entries(get().sessions)) if (x.client && !x.loading && x.status?.batteryPercent != null && !id.startsWith("demo:")) await serial(id, async () => {
    const now = get().sessions[id]; if (!now?.client || !now.status || now.client !== x.client) return;
    try { const { batteryPercent, charging, online } = await now.client.readStatus(); if (batteryPercent != null) patch(id, { status: { ...now.status, batteryPercent, charging, online } as LiveSession["status"] }); } catch { /* uykuda: son bilinen değer kalır */ }
  });
}
export async function setLang(l: Lang) { if (l === lang) return; saveLang(l); await rest(); window.uph?.reload(); }
export const setBatteryAlert = (batteryAlert: boolean) => { save("uph.pil", batteryAlert); set({ batteryAlert }); };

export async function start() {
  useHub.subscribe((s, old) => { if (s.raw !== old.raw || s.audio !== old.audio || s.sessions !== old.sessions || s.picks !== old.picks || s.custom !== old.custom) { record(); showBattery(); } });
  setInterval(() => void readBatteries(), 6e5);
  window.uph?.language(lang); startEngine();
  const readAudio = async () => { try { const list = await navigator.mediaDevices.enumerateDevices(), out = audioDevices(list); set({ audio: [...out, ...micDevices(list, out)] }); if (window.uph) ensureAudio(out, list); } catch { /* ses listesi yok */ } };
  navigator.mediaDevices?.addEventListener("devicechange", () => void readAudio());
  const sound = readAudio();
  if (!window.uph) return set({ scanned: true, scanError: tx("Cihaz taraması yalnızca masaüstü programında çalışır.") });
  window.uph.onUpdate((update) => set({ update }));
  void window.uph.updateInfo().then(({ version, now, store }) => { set({ version, update: now, fromStore: store }); const old = load("uph.version", ""); save("uph.version", version); if (old && old !== version) notify(tx("EkipmanHub {0} sürümüne güncellendi.", version)); });
  window.uph.onHidChanged(onList);
  const products = loadProducts();
  // Uykudaki kablosuz mouse uyanınca kendiliğinden görünsün.
  setInterval(() => { if (get().view.page === "home") for (const [id, x] of Object.entries(get().sessions)) if (x.error && !x.loading) void connect(id, true); }, 15000);
  const first = await window.uph.listHid();
  set({ scanError: first.error });
  onList(first.devices);
  await Promise.all([products, sound]);
}
