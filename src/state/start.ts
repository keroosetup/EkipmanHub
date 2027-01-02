import { scanCase } from "../lights/case-lights";
import { adopt, type Records } from "./adopt";
import { ensureAudio, restSound, startEngine } from "../sound/engine";
import { audioDevices, micDevices } from "../shared/audio-devices";
import { batteries, LowBattery } from "../shared/battery";
import { errorText } from "../shared/errors";
import { lang, saveLang, tx, type Lang } from "../shared/i18n";
import { shortTitle } from "../shared/products";
import { isPointing, type Device, type RawHid } from "../shared/types";
import { call, hasDesktop, listen, tell, tryCall } from "./desktop";
import { allDevices, deviceSite, mainDevices, pickOf, realDevices } from "./devices";
import { getHub, notify, saveRecords, setHub, useHub, type HubState } from "./hub";
import { remember, type Plugged } from "./known";
import { trouble } from "./log";
import { photoOf, shownName } from "./names";
import { closeMissing, connect, dropWrongPicks, readBatteries, retryFailed } from "./sessions";
import { saved } from "./storage";

const BATTERY_EVERY = 600_000;
const RETRY_EVERY = 15_000;
const PRODUCTS_EVERY = 1_800_000;

/** Eski sürümün numarayla tuttuğu kayıtlar cihazın kimliğine geçer. */
function moveRecords(): void {
  const next = adopt(getHub(), realDevices(getHub()));
  if (!next) return;
  const { picks, colors, photos, kinds, hidden, known, custom } = next as Pick<HubState, keyof Records>;
  saveRecords({ picks, colors, photos, kinds, hidden, known, custom });
  setHub({ picks, colors, photos, kinds, hidden, known, custom });
}
/** Takma-çıkarma: listeden düşen cihazın oturumu kapanır, tekrar takılınca baştan okunur. */
function onDeviceList(raw: readonly RawHid[]): void {
  const before = new Set(allDevices(getHub()).map((d) => d.id));
  setHub({ raw, scanned: true, scanError: null });
  moveRecords();
  dropWrongPicks(allDevices(getHub()));
  const now = allDevices(getHub());
  void scanCase();
  const present = new Set(now.map((d) => d.id));
  closeMissing(present);
  const { view } = getHub();
  if (view.page === "device" && present.has(view.id) && !before.has(view.id)) void connect(view.id);
  // Modeli ve pili ana sayfada gösterebilmek için takılan cihaz hemen okunur (yalnızca okuma).
  for (const d of now) if (!d.demo && isPointing(d.category)) void connect(d.id);
}

/** Takılan cihazlar "bu bilgisayara takılanlar" listesine işlenir. */
function record(): void {
  const s = getHub();
  /** Yanıt vermeyen (uyuyan) cihazın önceden okunmuş adı, alıcının genel adıyla ezilmez. */
  const nameAsleep = (d: Device): string | undefined => {
    const x = s.sessions[d.id];
    const waiting = !x || x.loading || !!x.error;
    if (!waiting || !isPointing(d.category) || d.chosen || deviceSite(d, undefined)?.first) return undefined;
    return s.known.find((k) => k.key === d.id)?.name;
  };
  const nameOf = (d: Device): string => {
    const pick = pickOf(s, d);
    if (pick) return shortTitle(pick);
    return s.sessions[d.id]?.status ? shownName(d, s) : (nameAsleep(d) ?? d.name);
  };
  const plugged = mainDevices(realDevices(s), s)
    .filter((d) => !s.hidden.includes(d.id))
    .map((device): Plugged => ({ device, name: nameOf(device), pick: photoOf(device, s) }));
  const known = remember(s.known, plugged, Date.now());
  if (known === s.known) return;
  saved.known.set([...known]);
  setHub({ known });
}
/** Pil: simgede gösterilir, 10 dakikada bir yalnızca okunur. */
const lowBattery = new LowBattery();
let shownBatteries = "";
function showBatteries(): void {
  const s = getHub();
  const list = batteries(realDevices(s), s.sessions, (d) => shownName(d, s));
  const sign = JSON.stringify(list);
  if (sign === shownBatteries) return;
  shownBatteries = sign;
  const low = lowBattery.feed(list);
  tell("battery", list, s.batteryAlert ? low : []);
}

async function readAudio(): Promise<void> {
  try {
    const list = await navigator.mediaDevices.enumerateDevices();
    const headsets = audioDevices(list);
    setHub({ audio: [...headsets, ...micDevices(list, headsets)] });
    moveRecords();
    if (hasDesktop()) void ensureAudio(headsets, list).catch((e: unknown) => trouble("Ses", errorText(e)));
  } catch (e) {
    trouble("Ses listesi", errorText(e));
  }
}
/** İnternetsiz açıldıysa veya bir mağaza o an yanıt vermediyse liste, yeniden sorulunca tamamlanır. */
async function readProducts(): Promise<void> {
  const products = await tryCall("products:list", []);
  if (products.length) setHub({ products });
}
/** Diskteki liste hemen gelir, mağazalardan geldikçe büyür. İlk liste gelene kadar beklenir. */
async function loadProducts(): Promise<void> {
  const firstList = new Promise<void>((resolve) => {
    listen("products:changed", (products) => {
      setHub({ products });
      resolve();
    });
  });
  window.addEventListener("online", () => void readProducts());
  setInterval(() => void readProducts(), PRODUCTS_EVERY);
  await Promise.race([firstList, readProducts()]);
}
async function readVersion(): Promise<void> {
  const { version, now, store } = await call("update:info");
  setHub({ version, update: now, fromStore: store });
  const old = saved.version.get();
  saved.version.set(version);
  if (old && old !== version) notify(tx("EkipmanHub {0} sürümüne güncellendi.", version));
}
export async function setLang(next: Lang): Promise<void> {
  if (next === lang()) return;
  saveLang(next);
  await restSound();
  tell("reload");
}

export async function start(): Promise<void> {
  useHub.subscribe((s, old) => {
    if (s.raw === old.raw && s.audio === old.audio && s.sessions === old.sessions && s.picks === old.picks && s.custom === old.custom) return;
    record();
    showBatteries();
  });
  setInterval(() => void readBatteries(), BATTERY_EVERY);
  setInterval(() => {
    if (getHub().view.page === "home") retryFailed();
  }, RETRY_EVERY);
  tell("lang", lang());
  startEngine();
  navigator.mediaDevices?.addEventListener("devicechange", () => void readAudio());
  const sound = readAudio();
  if (!hasDesktop()) {
    setHub({ scanned: true, scanError: tx("Cihaz taraması yalnızca masaüstü programında çalışır.") });
    return;
  }
  listen("update:state", (update) => setHub({ update }));
  void readVersion().catch((e: unknown) => trouble("Sürüm", errorText(e)));
  listen("hid:changed", onDeviceList);
  const products = loadProducts();
  try {
    onDeviceList(await call("hid:list"));
  } catch (e) {
    setHub({ scanned: true, scanError: errorText(e) });
  }
  await Promise.all([products, sound]);
}
