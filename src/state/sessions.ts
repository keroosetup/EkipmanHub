import { explain } from "../drivers/messages";
import { resolveDriver } from "../drivers/registry";
import type { Session } from "../drivers/session";
import { errorText, pause, PlainError, withTimeout } from "../shared/errors";
import { tx } from "../shared/i18n";
import { keyId, keyPlace } from "../shared/keys";
import { isDict } from "../shared/parse";
import { isPointing, type Device, type KeyboardClient, type KeyboardState, type KeySetting, type KeyWrite, type Light, type MouseClient, type MouseState, type Range, type RapidTrigger } from "../shared/types";
import { allDevices, brandFor, deviceById, deviceSite, pickFits, pickOf } from "./devices";
import { getHub, setHub, type LiveSession, type Outcome } from "./hub";
import { trouble } from "./log";
import { profileFits, type Profile } from "./profiles";
import { KEYBOARD_SETTINGS } from "./settings/keyboard";
import { MOUSE_SETTINGS } from "./settings/mouse";
import { same, type Restored, type Setting } from "./settings/setting";
import { saved } from "./storage";

/* ---- Oturum kaydı ---- */
type Shared = Pick<LiveSession, "keys" | "loading" | "error" | "outcomes" | "original">;
const empty = (loading: boolean): LiveSession => ({ kind: "none", client: null, status: null, keys: {}, loading, error: null, outcomes: {}, original: null });
function patch(id: string, change: Partial<Shared>): void {
  setHub((s) => {
    const x = s.sessions[id];
    return x ? { sessions: { ...s.sessions, [id]: { ...x, ...change } } } : s;
  });
}
function replace(id: string, make: (x: LiveSession) => LiveSession): void {
  setHub((s) => {
    const x = s.sessions[id];
    return x ? { sessions: { ...s.sessions, [id]: make(x) } } : s;
  });
}
const setStatus = (id: string, status: MouseState | KeyboardState): void => replace(id, (x) => (x.kind === "none" ? x : ({ ...x, status } as LiveSession)));
function remove(ids: readonly string[]): void {
  if (!ids.length) return;
  setHub((s) => ({ sessions: Object.fromEntries(Object.entries(s.sessions).filter(([id]) => !ids.includes(id))) }));
}
function setOutcome(id: string, key: string, outcome: Outcome): void {
  const x = getHub().sessions[id];
  if (x) patch(id, { outcomes: { ...x.outcomes, [key]: outcome } });
}
function fail(id: string, key: string, error: unknown): void {
  trouble(`Ayar ${key}`, errorText(error));
  setOutcome(id, key, { state: "error", message: explain(error) });
}

/* ---- Cihaza giden işler sırayla çalışır: yarım kalmış iki yazma üst üste binmez ---- */
const queues = new Map<string, Promise<unknown>>();
function serial<T>(id: string, job: () => Promise<T>): Promise<T> {
  const next = (queues.get(id) ?? Promise.resolve()).then(job, job);
  queues.set(
    id,
    next.catch(() => undefined),
  );
  return next;
}
const silent = (): string => tx("Cihaz yanıt vermiyor. Uykudaysa hareket ettir ya da bir tuşa bas, sonra yeniden dene.");
const CONNECT_LIMIT = 60_000;
const WRITE_LIMIT = 45_000;
const KEYS_LIMIT = 180_000;
const CLOSE_LIMIT = 4_000;
const readStatus = (client: MouseClient | KeyboardClient): Promise<MouseState | KeyboardState> => client.readStatus();
/** Kapanmayan bağlantı kimseyi bekletmez. */
const close = (client: MouseClient | KeyboardClient | null | undefined): Promise<void> => (client ? withTimeout(client.close(), CLOSE_LIMIT, silent).catch(() => undefined) : Promise.resolve());

/* ---- Bağlanma ---- */
const opening = new Map<string, Promise<void>>();
const siteOwned = (id: string): boolean => getHub().site === id;
/** Üreticinin sayfası cihazla konuşacaksa uygulama hiç bağlanmaz. */
export function connect(id: string, again = false): Promise<void> {
  const s = getHub();
  const device = deviceById(s, id);
  if (!device || opening.has(id) || siteOwned(id) || (s.sessions[id] && !again)) return Promise.resolve();
  if (deviceSite(device, pickOf(s, device))?.first) return Promise.resolve();
  const job = link(id, device).finally(() => {
    opening.delete(id);
    // Bağlanırken çıkarılıp yeniden takıldıysa baştan bağlanılır.
    if (!getHub().sessions[id] && !siteOwned(id) && deviceById(getHub(), id)) void connect(id);
  });
  opening.set(id, job);
  return job;
}
/** Yarıda bırakılan bağlanma sonradan ekrana karışmaz. */
interface Attempt {
  dead: boolean;
  session: Session | null;
}
async function link(id: string, device: Device): Promise<void> {
  const old = getHub().sessions[id]?.client;
  // Süren bir yazma varsa bitmesi beklenir; yazmanın ortasında bağlantı kesilmez.
  if (old) await serial(id, () => close(old));
  setHub((s) => ({ sessions: { ...s.sessions, [id]: empty(true) } }));
  const attempt: Attempt = { dead: false, session: null };
  try {
    await withTimeout(open(id, device, attempt), CONNECT_LIMIT, silent);
  } catch (e) {
    attempt.dead = true;
    // Uyuyan mouse 15 saniyede bir yeniden denenir: kapatılmayan bağlantı her denemede bir tane daha birikirdi.
    await close(attempt.session?.client);
    trouble(`Bağlanma ${device.name}`, errorText(e));
    replace(id, (x) => ({ ...empty(false), outcomes: x.outcomes, error: explain(e) }));
  }
}
const RETRIES = 3;
const RETRY_WAIT = 700;
/** Cihaz yeni takıldığında yapılandırma arayüzü birkaç yüz ms geç açılabiliyor. */
async function findDriver(device: Device): Promise<Session | null> {
  let session = await resolveDriver(device);
  if (device.demo || !isPointing(device.category) || typeof navigator === "undefined" || !navigator.hid) return session;
  for (let i = 0; !session && i < RETRIES; i++) {
    await pause(RETRY_WAIT);
    session = await resolveDriver(device);
  }
  return session;
}
async function start(session: Session): Promise<MouseState | KeyboardState> {
  await session.client.open?.();
  return readStatus(session.client);
}
async function open(id: string, device: Device, attempt: Attempt): Promise<void> {
  /** Cihaz bu arada çıkarıldı veya üreticinin sayfasına bırakıldı: açılan bağlantı ortada kalmaz. */
  const left = async (): Promise<boolean> => {
    if (!attempt.dead && getHub().sessions[id] && !siteOwned(id)) return false;
    await close(attempt.session?.client);
    if (!attempt.dead) patch(id, { loading: false });
    return true;
  };
  const pick = pickOf(getHub(), device);
  const known = pick ? { ...device, name: `${device.name} ${pick.title}`, brandId: brandFor(device, pick) } : device;
  attempt.session = await findDriver(known);
  if (await left()) return;
  if (!attempt.session) {
    patch(id, { loading: false });
    return;
  }
  let status: MouseState | KeyboardState;
  try {
    status = await start(attempt.session);
  } catch (e) {
    // Ortak alıcıda tür yanlış tahmin edilmiş olabilir: kullanıcı seçmediyse öteki türün sürücüsü de denenir.
    if (!device.unsure || getHub().kinds[device.id] || attempt.dead) throw e;
    const first = attempt.session.kind;
    await close(attempt.session.client);
    const other = await resolveDriver({ ...known, category: device.category === "mouse" ? "keyboard" : "mouse" });
    if (!other || other.kind === first) throw e;
    attempt.session = other;
    status = await start(other);
  }
  if (await left()) return;
  const { kind, client } = attempt.session;
  replace(id, (x) => ({ ...x, kind, client, status }) as LiveSession);
  // Marka şimdi kesinleşti: önceden seçilmiş başka markanın modeli kartta kalmaz.
  dropWrongPicks(allDevices(getHub()).filter((d) => d.id === id));
  if (kind === "keyboard") await loadKeys(id).catch((e: unknown) => fail(id, "keys", new PlainError(tx("Tuş ayarları okunamadı: {0}", explain(e)))));
  if (await left()) return;
  patch(id, { loading: false, original: snapshot(id, tx("İlk hali")) });
}
/** Takılı cihaza uymayan, önceden seçilmiş model silinir. */
export function dropWrongPicks(devices: readonly Device[]): void {
  const picks = { ...getHub().picks };
  const wrong = devices.filter((d) => {
    const pick = picks[d.id];
    return pick && !pickFits(d, pick);
  });
  if (!wrong.length) return;
  for (const d of wrong) delete picks[d.id];
  saved.picks.set(picks);
  setHub({ picks });
}
/** Listeden düşen cihazların oturumu kapanır, tekrar takılınca baştan okunur. */
export function closeMissing(present: ReadonlySet<string>): void {
  const gone = Object.entries(getHub().sessions).filter(([id]) => !present.has(id) && !id.startsWith("demo:"));
  for (const [id, x] of gone) {
    void close(x?.client);
    queues.delete(id);
    previews.delete(id);
  }
  remove(gone.map(([id]) => id));
}
/** Üretici sayfası cihazla konuşurken uygulama aradan çekilir, kapanınca yeniden bağlanır. Yarım kalmış bağlanma varsa bitmesi beklenir. */
export async function setSite(id: string | null): Promise<void> {
  const before = getHub().site;
  if (before === id) return;
  setHub({ site: id });
  if (id) {
    const waiting = opening.get(id);
    if (waiting) await Promise.race([waiting, pause(CLOSE_LIMIT)]);
    const x = getHub().sessions[id];
    if (x) {
      await serial(id, () => close(x.client));
      if (siteOwned(id)) remove([id]);
    }
  }
  if (before) void connect(before);
}

async function loadKeys(id: string): Promise<void> {
  const x = getHub().sessions[id];
  if (x?.kind !== "keyboard" || !x.client || !x.status.matrix) return;
  if (x.client.readKeys) {
    patch(id, { keys: await x.client.readKeys() });
    return;
  }
  if (!x.client.readKey) return;
  const keys: Record<string, KeySetting> = {};
  for (const [r, row] of x.status.matrix.entries()) for (const [c, code] of row.entries()) if (code) keys[keyId(r, c)] = await x.client.readKey(r, c);
  patch(id, { keys });
}

/* ---- Ayar yazma: yazılır, geri okunur ve yalnızca okunan değer eşleşirse "doğrulandı" denir ---- */
type AnySetting = Setting<unknown, unknown>;
const settingsOf = (x: LiveSession): Readonly<Record<string, AnySetting | undefined>> => (x.kind === "mouse" ? MOUSE_SETTINGS : KEYBOARD_SETTINGS) as unknown as Record<string, AnySetting>;
/** Sürücü cihazı tanıyor ama değiştirilebilecek hiçbir ayar sunmuyor: yalnızca adı, bazen de pili okunuyor. Uyuyan cihaz bundan sayılmaz. */
export function offersNothing(x: LiveSession): boolean {
  if (x.kind === "none" || !x.client || x.status.online === false) return false;
  const { client, status } = x;
  if (x.kind === "keyboard" && (x.client.readKey || x.client.readKeys || x.client.setKeyColor)) return false;
  return !Object.values(settingsOf(x)).some((s) => s?.can(client, status));
}
const notConnected = (): PlainError => new PlainError(tx("Cihaz bağlı değil."));
const isBlind = (got: unknown): boolean => (Array.isArray(got) ? got.some(isBlind) : isDict(got) && got.blind === true);
function verdict(s: AnySetting, value: unknown, before: unknown, got: unknown, blind: boolean): Outcome {
  // Tuş atamasında yalnızca değişen tuşlar verilir; geri kalanı eskisi gibi olmalıdır.
  const wanted = s.key === "buttons" && isDict(before) && isDict(value) ? { ...before, ...value } : value;
  const ok = s.equal && value && got ? s.equal(value, got) : same(wanted, got);
  if (ok) return { state: "verified", ...(blind || isBlind(got) ? { blind: true } : {}) };
  const note = got == null ? null : (s.explain?.(value, got) ?? null);
  return { state: "mismatch", got: typeof got === "object" ? tx("farklı") : String(got), ...(note ? { note } : {}) };
}
const turns = new Map<string, number>();
/** loose: yedekten dönen değer seçeneklerde yok; kabul edip etmeyeceğine sürücü karar verir. */
export function applySetting(id: string, key: string, value: unknown, loose = false): Promise<boolean> {
  setOutcome(id, key, { state: "busy" });
  const lane = `${id} ${key}`;
  const turn = (turns.get(lane) ?? 0) + 1;
  turns.set(lane, turn);
  // Bekleyen önizleme adımları, asıl yazmanın ardından eski değeri geri getirmesin.
  if (key === "light") previews.get(id)?.next.splice(0);
  return serial(id, async () => {
    const x = getHub().sessions[id];
    const s = x && settingsOf(x)[key];
    // Sırada beklerken aynı ayarın daha yenisi geldiyse ara değer cihaza hiç gitmez.
    if (s?.latest && turns.get(lane) !== turn) return true;
    if (!x?.client || !s) {
      fail(id, key, notConnected());
      return false;
    }
    const { client } = x;
    try {
      const outcome = await withTimeout(write(id, client, x.status, s, value, loose), WRITE_LIMIT, silent);
      setOutcome(id, key, outcome);
      return outcome.state === "verified";
    } catch (e) {
      fail(id, key, e);
      // Ekranda istenen değil, cihazda gerçekte olan değer dursun.
      await withTimeout(readStatus(client), WRITE_LIMIT, silent)
        .then((status) => setStatus(id, status))
        .catch(() => undefined);
      return false;
    }
  });
}
async function write(id: string, client: MouseClient | KeyboardClient, before: MouseState | KeyboardState, s: AnySetting, value: unknown, loose: boolean): Promise<Outcome> {
  if (!s.can(client, before)) throw new PlainError(tx("Bu cihaz bu ayarı desteklemiyor."));
  const problem = loose ? null : s.check(value, before);
  if (problem) throw new PlainError(problem);
  await s.write(client, value, before);
  const status = (await (s.refresh ? s.refresh(client, before) : readStatus(client))) as MouseState | KeyboardState;
  setStatus(id, status);
  const unread = "dpi" in status && (!!status.blind || !!status.unread?.includes(s.key));
  return verdict(s, value, s.read(before), s.read(status), unread);
}

/** Alıcının ekran resimleri: gönderirken araya başka komut girmesin diye cihazın kendi sırasında çalışır. */
export const dongleImages = <T>(id: string, job: (client: MouseClient) => Promise<T>): Promise<T> =>
  serial(id, async () => {
    const x = getHub().sessions[id];
    if (x?.kind !== "mouse" || !x.client) throw new PlainError(tx("Mouse'a ulaşılamıyor. Hareket ettirip yeniden dene."));
    return job(x.client);
  });

/** Renk veya parlaklık sürüklenirken klavyede anında gösterir. Aradaki adımlar atlanır, cihaz hep son değere yetişir. */
interface Preview {
  next: Light[];
  busy: boolean;
}
const previews = new Map<string, Preview>();
export function previewLight(id: string, light: Light): void {
  const p = previews.get(id) ?? { next: [], busy: false };
  previews.set(id, p);
  p.next = [light];
  if (p.busy) return;
  p.busy = true;
  const show = async (): Promise<void> => {
    for (let l = p.next.pop(); l; l = p.next.pop()) {
      const x = getHub().sessions[id];
      if (x?.kind === "keyboard") await withTimeout(x.client?.previewLight?.(l) ?? Promise.resolve(), WRITE_LIMIT, silent);
    }
  };
  void serial(id, show)
    .catch(() => undefined)
    .finally(() => {
      p.busy = false;
      const rest = p.next.pop();
      if (rest) previewLight(id, rest);
    });
}

/* ---- Tuş tuş ayarlar ---- */
export interface KeyChange {
  travel?: number;
  rt?: RapidTrigger;
  color?: string;
}
const CLOSE_MM = 0.0051;
const inside = (n: number, l: Range): boolean => n >= l.min - 1e-9 && n <= l.max + 1e-9;
function checkKey(v: KeyChange, s: KeyboardState): void {
  const { travelLimits: travel, rtLimits: rt } = s;
  if (v.travel != null && !inside(v.travel, travel)) throw new PlainError(tx("Tetiklenme {0} ile {1} mm arasında olmalı.", travel.min, travel.max));
  if (v.rt?.enabled && !(inside(v.rt.press, rt) && inside(v.rt.release, rt))) throw new PlainError(tx("Rapid trigger {0} ile {1} mm arasında olmalı.", rt.min, rt.max));
}
const near = (a: number, b: number): boolean => Math.abs(a - b) < CLOSE_MM;
/** Rapid trigger kapalıyken mesafelerin önemi yoktur. */
const sameTrigger = (a: RapidTrigger, b: RapidTrigger): boolean => a.enabled === b.enabled && (!a.enabled || (near(a.press, b.press) && near(a.release, b.release)));
const tookKey = (v: KeyChange, got: KeySetting | undefined): boolean => !!got && (v.travel == null || near(v.travel, got.travel)) && (!v.rt || sameTrigger(v.rt, got.rt));

/** Cihazın gerçekte kaydettiği değerler `keys`e işlenir; istenenden farklı kalan tuş sayısı döner. */
async function writeAll(client: KeyboardClient, state: KeyboardState, keys: Record<string, KeySetting>, changes: readonly (readonly [string, KeyChange])[]): Promise<number> {
  if (!client.readKeys || !client.writeKeys) return 0;
  const list = changes.map(([id, v]): KeyWrite => ({ id, ...(v.travel != null ? { travel: v.travel } : {}), ...(v.rt && state.rtMode !== "none" ? { rt: v.rt } : {}) }));
  await client.writeKeys(list);
  const now = await client.readKeys();
  for (const id of Object.keys(keys)) if (!(id in now)) delete keys[id];
  Object.assign(keys, now);
  return list.filter((v) => !tookKey(v, now[v.id])).length;
}
async function writeOneByOne(client: KeyboardClient, keys: Record<string, KeySetting>, changes: readonly (readonly [string, KeyChange])[]): Promise<number> {
  let wrong = 0;
  for (const [id, v] of changes) {
    const [r, c] = keyPlace(id);
    if (v.travel != null) await client.setKeyTravel?.(r, c, v.travel);
    if (v.rt) await client.setKeyRapidTrigger?.(r, c, v.rt);
    if (v.color) await client.setKeyColor?.(r, c, v.color);
    const got = await client.readKey?.(r, c);
    if (got) keys[id] = got;
    if (!tookKey(v, got)) wrong++;
  }
  return wrong;
}
export function applyKeys(id: string, ids: readonly string[], change: KeyChange | ((id: string) => KeyChange)): Promise<boolean> {
  setOutcome(id, "keys", { state: "busy" });
  return serial(id, async () => {
    const x = getHub().sessions[id];
    if (x?.kind !== "keyboard" || !x.client || !(x.client.readKey || x.client.readKeys)) {
      fail(id, "keys", notConnected());
      return false;
    }
    const { client, status } = x;
    const keys = { ...x.keys };
    try {
      const changes = ids.filter((k) => keys[k]).map((k) => [k, typeof change === "function" ? change(k) : change] as const);
      // Sınır dışı tek değer varsa hiçbir tuşa yazılmaz.
      for (const [, v] of changes) checkKey(v, status);
      const job = client.readKeys && client.writeKeys ? writeAll(client, status, keys, changes) : writeOneByOne(client, keys, changes);
      const wrong = await withTimeout(job, KEYS_LIMIT, silent);
      patch(id, { keys });
      setOutcome(id, "keys", wrong ? { state: "mismatch", got: tx("{0} tuşta farklı", wrong) } : { state: "verified" });
      return wrong === 0;
    } catch (e) {
      patch(id, { keys });
      fail(id, "keys", e);
      return false;
    }
  });
}

/* ---- Profiller ---- */
/** Işığını bildirmeyen cihazda henüz seçilmemiş mod yedeğe yazılmaz: geri yüklenecek bir şey yoktur. */
function worthSaving(value: unknown): unknown {
  const empty = (x: unknown): boolean => isDict(x) && "modes" in x && x.mode == null;
  if (Array.isArray(value)) {
    const list = value.filter((x) => !empty(x));
    return list.length || !value.length ? list : undefined;
  }
  return value == null || empty(value) ? undefined : value;
}
export function snapshot(id: string, name: string): Profile | null {
  const s = getHub();
  const x = s.sessions[id];
  const d = deviceById(s, id);
  if (!x?.client || !d) return null;
  const settings: Record<string, unknown> = {};
  for (const [key, def] of Object.entries(settingsOf(x))) {
    const value = def?.can(x.client, x.status) ? worthSaving(def.read(x.status)) : undefined;
    if (value !== undefined) settings[key] = structuredClone(value);
  }
  return {
    format: "uph-profile",
    version: 1,
    id: crypto.randomUUID(),
    name,
    createdAt: new Date().toISOString(),
    device: { name: d.name, vendorId: d.vendorId, productId: d.productId, category: d.category },
    settings,
    ...(Object.keys(x.keys).length ? { keys: structuredClone(x.keys) } : {}),
  };
}
export async function applyProfile(id: string, profile: Profile): Promise<{ done: number; failed: string[] }> {
  const x = getHub().sessions[id];
  const d = deviceById(getHub(), id);
  if (!x?.client || !d) throw notConnected();
  if (!profileFits(profile, d)) throw new PlainError(tx('Bu profil "{0}" için. Başka modele uygulanmaz.', profile.device.name));
  const defs = settingsOf(x);
  const failed: string[] = [];
  let done = 0;
  for (const [key, value] of Object.entries(profile.settings)) {
    const now = getHub().sessions[id];
    const def = defs[key];
    if (!now?.client) throw notConnected();
    if (!def || value == null || !def.can(now.client, now.status)) continue;
    if (same(def.read(now.status), value)) {
      done++;
      continue;
    }
    const back: Restored<unknown> = def.restore ? (def.restore(value, now.status) ?? { value }) : { value };
    const ok = back.value === null || (await applySetting(id, key, back.value, back.loose));
    if (ok && !back.partial) done++;
    else failed.push(def.label);
  }
  const wanted = profile.keys;
  if (wanted) {
    const now = getHub().sessions[id]?.keys ?? {};
    const changed = Object.keys(wanted).filter((k) => now[k] && !same(now[k], wanted[k]));
    if (changed.length) {
      if (await applyKeys(id, changed, (k) => wanted[k] ?? {})) done++;
      else failed.push(tx("Tuş ayarları"));
    }
  }
  return { done, failed };
}

/* ---- Pil: yalnızca okunur ---- */
export async function readBatteries(): Promise<void> {
  for (const [id, x] of Object.entries(getHub().sessions)) {
    if (!x?.client || x.loading || x.status.batteryPercent == null || id.startsWith("demo:")) continue;
    const { client } = x;
    await serial(id, async () => {
      const now = getHub().sessions[id];
      if (now?.client !== client) return;
      try {
        const { batteryPercent, charging, online } = await withTimeout(readStatus(client), WRITE_LIMIT, silent);
        if (batteryPercent != null) replace(id, (s) => (s.kind === "none" ? s : ({ ...s, status: { ...s.status, batteryPercent, charging, online } } as LiveSession)));
      } catch {
        // Uykuda: son bilinen değer kalır.
      }
    });
  }
}
/** Yanıt vermemiş cihazlar yeniden denenir: uykudaki kablosuz mouse uyanınca kendiliğinden görünsün. */
export function retryFailed(): void {
  for (const [id, x] of Object.entries(getHub().sessions)) if (x?.error && !x.loading) void connect(id, true);
}
