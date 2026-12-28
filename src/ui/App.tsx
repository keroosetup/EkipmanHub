import { lang, tx } from "../core/dil";
import { AudioLines, Keyboard, LayoutGrid, EyeOff, ListVideo, Search, Mic, Mouse, RefreshCw, RotateCcw, Settings, Stethoscope, X, Contrast, Moon, Sun } from "lucide-react";
import { readTheme, setTheme, type Theme } from "../core/theme";
import { useEffect, useMemo, useRef, useState } from "react";
import { BRANDS, brandIn } from "../core/catalog";
import { JACK_ID, sharedId } from "../core/enumeration";
import { answerName, liveName } from "../core/identity";
import { linkState, LINK_TEXT } from "../core/link-state";
import { notPlugged } from "../core/known";
import { VIA_SITE, type Site, otherVersion } from "../core/sites";
import { allDevices, closeTab, deviceSite, connect, openDevice, setDemo, setPick, mainDevices, setColor, setHidden, setShowUnknown, setBatteryAlert, setLang, useHub, setKind, answer, forgetAnswer } from "../core/store";
import type { Category, KeyboardState, MouseState, Peripheral, TransportKind } from "../core/types";
import { CatalogPage } from "./CatalogPage";
import { DeviceArt } from "./DeviceArt";
import { sameBrand, inColor, matchProduct, shortTitle, swatch } from "../core/products";
import { ShopImage } from "./ShopImage";
import { BasicPanel } from "./BasicPanel";
import { GenericPage } from "./GenericPage";
import { KeyboardPage } from "./KeyboardPage";
import { MacroPage } from "./MacroPage";
import { MicPanel } from "./MicPanel";
import { Caps } from "./parts";
import { MousePage } from "./MousePage";
import { ProductPicker } from "./ProductPicker";
import { ProblemDialog } from "./Report";
import { WhichOne } from "./WhichOne";
import { SitePage, SiteReload } from "./SitePage";
import { HeadsetPage } from "./HeadsetPage";
import { TestsPage } from "./tests/TestsPage";

const OPEN: Partial<Record<Category, string>> = { mouse: tx("Mouse ayarları"), keyboard: tx("Klavye ayarları"), audio: tx("Kulaklık ayarları"), mic: tx("Mikrofon ayarları") };
const LINK: Record<TransportKind, string> = { "usb-wired": tx("Kabloyla takılı"), usb: tx("USB ile takılı"), "dongle-24ghz": tx("2.4 GHz alıcı takılı"), bluetooth: tx("Bluetooth ile bağlı"), "virtual-mock": tx("Sanal cihaz") };
const PAGES = [["tests", tx("Testler"), Stethoscope], ["macros", tx("Makrolar"), ListVideo], ["catalog", tx("Markalar"), LayoutGrid]] as const;
function useDevices() { const raw = useHub((s) => s.raw), audio = useHub((s) => s.audio), showDemo = useHub((s) => s.showDemo), custom = useHub((s) => s.custom), sessions = useHub((s) => s.sessions), kinds = useHub((s) => s.kinds); return allDevices({ raw, audio, showDemo, custom, sessions, kinds }); }
const Demo = () => <span className="rounded bg-amber px-1.5 text-[12px] font-semibold text-desk">{tx("Demo")}</span>;

export function App() {
  const view = useHub((s) => s.view), notice = useHub((s) => s.notice), wide = useHub((s) => !!s.site), known = useHub((s) => s.known), devices = useDevices();
  const gone = view.page === "device" && !devices.some((d) => d.id === view.id) ? known.find((k) => k.key === view.id.replace(/^(audio|mic):/, "").split(":").slice(0, 2).map((h) => parseInt(h, 16)).join(":")) : undefined;
  const device = view.page === "device" ? devices.find((d) => d.id === view.id) : undefined;
  return (
    <div className="grid h-full grid-rows-[auto_auto_1fr]">
      <TopBar devices={devices} />
      <div><UpdateBanner /></div>
      <main className={wide ? "min-h-0 overflow-hidden px-4 py-4" : "overflow-y-auto px-8 py-8"}>
        {view.page === "home" ? <Home devices={devices} /> : <div key={view.page === "device" ? view.id : view.page} className={`page-in ${wide ? "flex h-full flex-col" : "mx-auto max-w-[1080px]"}`}>
          {view.page === "tests" ? <TestsPage /> : view.page === "catalog" ? <CatalogPage /> : view.page === "macros" ? <MacroPage /> : device ? <DevicePage key={device.id} device={device} />
            : <div className="rounded-lg bg-tray p-8"><h1 className="text-xl font-semibold">{notPlugged(gone?.category)}</h1><p className="mt-1 text-dim">{tx("Tekrar takınca bu sayfa kendiliğinden açılır.")}</p></div>}
        </div>}
      </main>
      {notice && <div role="status" className={`toast-in fixed bottom-6 left-1/2 max-w-xl -translate-x-1/2 rounded-md px-4 py-2.5 font-medium text-desk shadow-lg ${notice.tone === "bad" ? "bg-red" : "bg-legend"}`}>{notice.text}</div>}
    </div>
  );
}
function TopBar({ devices }: { devices: Peripheral[] }) {
  const [problem, setProblem] = useState(false);
  const view = useHub((s) => s.view), tabs = useHub((s) => s.tabs), sessions = useHub((s) => s.sessions), picks = useHub((s) => s.picks), demo = useHub((s) => s.showDemo), unknown = useHub((s) => s.showUnknown), hidden = useHub((s) => s.hidden), menu = useHub((s) => s.menuOpen), setMenu = (menuOpen: boolean) => useHub.setState({ menuOpen }), box = useRef<HTMLDivElement>(null), bar = useRef<HTMLElement>(null);
  // Çok cihaz açıkken seçili sekme hep görünür.
  useEffect(() => { bar.current?.querySelector("[aria-current]")?.parentElement?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [view, tabs]);
  useEffect(() => { if (!menu) return; const off = (e: Event) => { if (!(e instanceof KeyboardEvent) ? !box.current?.contains(e.target as Node) : e.key === "Escape") setMenu(false); }; window.addEventListener("pointerdown", off); window.addEventListener("keydown", off); return () => { window.removeEventListener("pointerdown", off); window.removeEventListener("keydown", off); }; }, [menu]);
  const icon = (on: boolean) => `icon grid size-9 cursor-pointer place-items-center rounded-md ${on ? "bg-cap text-teal" : "text-dim hover:bg-cap/60 hover:text-legend"}`;
  return (
    <header className="flex h-14 min-w-0 items-center gap-3 bg-tray px-4">
      <button type="button" className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 font-bold [font-stretch:118%] ${view.page === "home" ? "text-teal" : "hover:text-teal"}`} onClick={() => useHub.setState({ view: { page: "home" } })}><Logo />{tx("EkipmanHub")}</button>
      <nav ref={bar} aria-label={tx("Açık cihazlar")} className="tabbar flex min-w-0 flex-1 gap-2 overflow-x-auto" onWheel={(e) => { e.currentTarget.scrollLeft += e.deltaY; }}>
        {tabs.map((id) => devices.find((d) => d.id === id)).filter((d) => !!d).map((d) => { const on = view.page === "device" && view.id === d.id, pick = picks[`${d.vendorId}:${d.productId}`], title = pick ? shortTitle(pick) : liveName(d, sessions[d.id]?.status?.name); return (
          <span key={d.id} className={`pop-in flex shrink-0 items-center rounded-md transition-colors ${on ? "bg-cap" : "bg-desk"}`}><button type="button" className="max-w-52 cursor-pointer truncate py-1.5 pl-3" aria-current={on ? "page" : undefined} onClick={() => openDevice(d.id)}>{title}</button><button type="button" className="cursor-pointer p-2 text-dim hover:text-legend" aria-label={tx("{0} sekmesini kapat", title)} onClick={() => closeTab(d.id)}><X size={14} /></button></span>); })}
      </nav>
      <div className="flex shrink-0 gap-1">{PAGES.map(([page, text, I]) => <button key={page} type="button" title={text} aria-label={text} className={icon(view.page === page)} onClick={() => useHub.setState({ view: { page } })}><I size={19} /></button>)}
        <div ref={box} className="relative"><button type="button" title={tx("Program ayarları")} aria-label={tx("Program ayarları")} aria-expanded={menu} className={icon(menu)} onClick={() => setMenu(!menu)}><Settings size={19} /></button>
          {menu && <div className="menu-in absolute right-0 top-11 z-20 w-80 rounded-md border border-line bg-tray p-4 shadow-xl"><label className="flex cursor-pointer items-start gap-3"><input type="checkbox" className="mt-1 accent-teal" checked={demo} onChange={(e) => setDemo(e.target.checked)} /><span>{tx("Demo cihazları göster")}<span className="block text-[13px] text-dim">{tx("Yalnızca takılı mouse veya klavye yokken görünürler.")}</span></span></label><label className="mt-3 flex cursor-pointer items-start gap-3"><input type="checkbox" className="mt-1 accent-teal" checked={unknown} onChange={(e) => setShowUnknown(e.target.checked)} /><span>{tx("Tanınmayan klavye ve mouse'u göster")}<span className="block text-[13px] text-dim">{tx("Taktığın cihaz ana sayfada çıkmıyorsa aç.")}</span></span></label><BatteryAlert />{hidden.length > 0 && <button type="button" className="cap mt-3" onClick={() => setHidden([])}>{tx("Gizlenenleri geri getir")}</button>}<Interface /><button type="button" className="cap mt-4 w-full" onClick={() => { setMenu(false); setProblem(true); }}>{tx("Sorun bildir")}</button><UpdateInfo /></div>}
        </div></div>
      {problem && <ProblemDialog close={() => setProblem(false)} />}
    </header>
  );
}
const THEMES: [Theme, string, typeof Sun][] = [["light", tx("Aydınlık"), Sun], ["dark", tx("Karanlık"), Moon], ["system", tx("Sistem"), Contrast]];
function Interface() {
  const [theme, pick] = useState(readTheme);
  return <section className="mt-4 border-t border-line pt-3"><h2 className="font-semibold">{tx("Arayüz ayarları")}</h2>
    <label className="mt-2 block"><span className="mb-1 block text-dim">{tx("Dil")}</span><select className="field w-full" value={lang} onChange={(e) => void setLang(e.target.value === "en" ? "en" : "tr")}><option value="tr">Türkçe</option><option value="en">English</option></select></label>
    <span className="mb-1 mt-3 block text-dim">{tx("Tema")}</span>
    <div role="group" aria-label={tx("Tema")} className="segment">{THEMES.map(([id, text, I]) => <button key={id} type="button" aria-pressed={theme === id} onClick={() => { pick(id); setTheme(id); }}><I size={16} />{text}</button>)}</div></section>;
}
function BatteryAlert() {
  const on = useHub((s) => s.batteryAlert);
  return <label className="mt-3 flex cursor-pointer items-start gap-3"><input type="checkbox" className="mt-1 accent-teal" checked={on} onChange={(e) => setBatteryAlert(e.target.checked)} /><span>{tx("Pil azalınca haber ver")}<span className="block text-[13px] text-dim">{tx("Pil bilgisi veren kablosuz cihazlarda %20'nin altında bildirim çıkar.")}</span></span></label>;
}
/** Yalnızca yapılacak bir şey varken görünür. */
function UpdateButton({ short }: { short?: boolean }) {
  const u = useHub((s) => s.update), [busy, setBusy] = useState(false);
  if (u.state !== "ready" && u.state !== "setup" && u.state !== "store") return null;
  return <button type="button" className="cap cap-main shrink-0" disabled={busy} title={u.notes?.join("\n")} onClick={() => { setBusy(true); useHub.setState({ updating: true }); void window.uph?.updateApply().finally(() => setBusy(false)); }}>{short ? tx("Güncelle") : u.state === "store" ? (u.version ? tx("{0} sürümüne güncelle", u.version) : tx("Güncelle")) : u.state === "ready" ? tx("{0} hazır, yeniden başlat", u.version) : tx("{0} sürümünü indir ve kur", u.version)}</button>;
}
/** Ayarları açmaya gerek kalmadan yeni sürümü haber verir; "Sonra" denirse bu sürüm için kapanır. */
function UpdateBanner() {
  const u = useHub((s) => s.update), [later, setLater] = useState(""), key = `${u.state}${u.version ?? ""}`;
  const started = useHub((s) => s.updating);
  if (started && (u.state === "loading" || u.state === "error" || u.state === "checking")) return <section role="status" className="flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-line bg-cap px-6 py-3"><b className="min-w-0 flex-1 text-base">{u.state === "loading" ? tx("{0} indiriliyor, %{1}", u.version ?? "", u.percent ?? 0) : u.state === "checking" ? tx("Bakılıyor…") : tx("Güncelleme indirilemedi. İnternetini denetleyip yeniden dene.")}</b>
    {u.state === "error" && <button type="button" className="cap cap-main shrink-0" onClick={() => void window.uph?.updateCheck()}>{tx("Yeniden dene")}</button>}</section>;
  if ((u.state !== "ready" && u.state !== "setup" && u.state !== "store") || later === key) return null;
  return <section role="alert" className="flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-line bg-cap px-6 py-3"><b className="min-w-0 flex-1 text-base">{tx("Yeni Güncelleme mevcut")}</b>
    <UpdateButton short /><button type="button" className="cursor-pointer rounded-md px-3 py-1.5 text-dim hover:text-legend" onClick={() => setLater(key)}>{tx("Sonra")}</button></section>;
}
function UpdateInfo() {
  const u = useHub((s) => s.update), version = useHub((s) => s.version), wait = u.state === "checking" || u.state === "loading";
  const text = { idle: "", checking: tx("Bakılıyor…"), latest: tx("En güncel sürümü kullanıyorsun."), loading: u.version ? tx("{0} indiriliyor, %{1}", u.version, u.percent ?? 0) : tx("Yeni sürüm indiriliyor, %{0}", u.percent ?? 0), ready: tx("{0} indi. Yeniden başlatınca açılır.", u.version), setup: tx("{0} çıktı. Bu sürüm yeniden kurulum istiyor.", u.version), store: tx("Yeni sürüm çıktı. Güncelle'ye basınca buradan kurulur. Kurulum bitince uygulama kapanabilir, yeniden açman yeter."), error: tx("Güncelleme bilgisine ulaşılamadı. İnternetini denetleyip yeniden dene.") }[u.state];
  return <div className="mt-4 border-t border-line pt-3"><p>{tx("Sürüm")}{" "}{version}</p>{text && <p role="status" className="text-[13px] text-dim">{text}</p>}{(u.state === "ready" || u.state === "setup") && !!u.notes?.length && <ul className="mt-1 list-disc pl-4 text-[13px] text-dim">{u.notes.map((n) => <li key={n}>{n}</li>)}</ul>}<div className="mt-3 flex flex-wrap gap-2"><UpdateButton /><button type="button" className="cap" disabled={wait} onClick={() => void window.uph?.updateCheck()}>{tx("Güncelleme denetle")}</button></div></div>;
}
function Home({ devices }: { devices: Peripheral[] }) {
  const error = useHub((s) => s.scanError), scanned = useHub((s) => s.scanned), sessions = useHub((s) => s.sessions), showUnknown = useHub((s) => s.showUnknown), picks = useHub((s) => s.picks), custom = useHub((s) => s.custom), hidden = useHub((s) => s.hidden);
  const main = mainDevices(devices.filter((d) => !d.demo && !hidden.includes(d.id)), { sessions, showUnknown, picks, custom });
  const rank = (d: Peripheral) => ["keyboard", "mouse", "audio", "mic"].indexOf(d.category);
  const gear = main.some((d) => d.category !== "audio" && d.category !== "mic"), cards = (gear ? main : [...main, ...devices.filter((d) => d.demo)]).sort((a, b) => rank(a) - rank(b));
  return (
    <div className="page-in mx-auto flex min-h-full max-w-[1240px] flex-col justify-center">
      <div className="mb-7 text-center"><h1 className="text-2xl font-semibold">{main.length ? tx("Hangi cihazı ayarlamak istiyorsun?") : scanned ? tx("Bir cihaz tak") : tx("Cihazlar aranıyor…")}</h1>
        {!gear && scanned && <p className="mt-1 text-dim">{tx("Mouse veya klavyeni taktığında burada kendiliğinden görünür.")}{cards.some((d) => d.demo) && tx(" Şimdilik demo cihazlarla gezebilirsin.")}</p>}
        {error && <p className="mt-2 text-red">{tx("Cihaz taraması çalışmadı:")}{" "}{error}</p>}</div>
      <ul className="flex flex-wrap justify-center gap-6">{cards.map((d) => <Card key={d.id} device={d} wide={cards.length === 1} compact={cards.length > 2} />)}</ul>
    </div>
  );
}
/** Uygulamanın simgesi: üç klavye tuşundan E. */
const Logo = () => <svg viewBox="0 0 16 16" className="size-[22px]" aria-hidden="true"><path fill="#1d1e21" stroke="#44464d" strokeWidth=".6" d="M.3.3h15.4v15.4H.3z" /><path fill="#fff" d="M4 3.2h8v2.5H4zM4 6.75h5.4v2.5H4zM4 10.3h8v2.5H4z" /></svg>;
function Card({ device, wide, compact }: { device: Peripheral; wide: boolean; compact: boolean }) {
  const key = `${device.vendorId}:${device.productId}`;
  const brand = BRANDS.find((b) => b.id === device.brandId)?.name, session = useHub((s) => s.sessions[device.id]), products = useHub((s) => s.products);
  const pick = useHub((s) => s.picks[key]), [choose, setChoose] = useState(false);
  const st = session?.status, name = pick ? shortTitle(pick) : liveName(device, st?.name);
  const color = useHub((s) => s.colors[key]), nameless = !device.demo && !brand && !device.maybe && !pick && !st && (device.category === "keyboard" || device.category === "mouse") && !device.chosen, ask = !pick && !device.demo && (!!device.doubt || nameless), [which, setWhich] = useState<{ brandId?: string } | null>(null);
  const base = useMemo(() => (pick ?? device.photo ?? matchProduct(products, { name: device.demo && device.category === "mouse" ? "WLMouse Beast X" : name, brand: brand ?? null, category: device.category })), [products, name, brand, pick, device]);
  const product = base && inColor(base, color), shade = base?.colors?.find((c) => c.image === product?.image)?.name;
  const small = "grid size-9 cursor-pointer place-items-center rounded-md bg-desk/80 text-dim hover:text-legend";
  return (
    <li className={`card group relative flex flex-col overflow-hidden rounded-xl border border-line bg-tray hover:border-teal ${wide ? "w-[760px] max-w-full" : "w-[calc(50%-12px)] min-w-[400px] max-w-[600px]"}`}>
      <button type="button" className="flex flex-1 cursor-pointer flex-col text-left" onClick={() => openDevice(device.id)}>
        <span className={`block w-full bg-capedge/50 ${device.category === "keyboard" ? (product ? "p-2" : "p-8") : compact ? "p-4" : "px-8 py-6"} overflow-hidden ${wide ? "h-72" : compact ? "h-44" : "h-60"}`}>{product ? <ShopImage product={product} width={1400} className="h-full w-full object-contain" fallback={<DeviceArt device={device} />} /> : <DeviceArt device={device} />}</span>
        <span className="flex w-full flex-1 items-center gap-4 border-t border-line p-5"><span className="min-w-0 flex-1"><b className="flex items-center gap-2 text-xl font-semibold"><span className="truncate">{name}</span>{device.demo && <Demo />}</b><span className="block text-dim">{device.demo ? tx("Sanal cihaz, gerçek donanımı değiştirmez") : `${brand ? `${brand}, ` : ""}${device.id === JACK_ID ? (pick ? tx("3,5 mm girişte") : tx("Modelini seçince fotoğrafı gelir")) : nameless ? tx("Markasını bildirmiyor") : `${LINK[device.transport]}${device.maybe && !st ? tx(", markası bağlanınca yazılır") : ""}`}${st?.batteryPercent != null ? tx(", pil %{0}", st.batteryPercent) : session?.error ? tx(", yanıt vermiyor (uykuda olabilir)") : ""}`}</span></span>
          <span className="cap cap-main shrink-0">{OPEN[device.category]}</span></span>
      </button>
      {base?.colors && <div role="group" aria-label={tx("{0} rengi", name)} className="flex flex-wrap items-center gap-2.5 px-5 pb-4">{base.colors.map((c) => { const s = swatch(c.name), on = shade === c.name; return <button key={c.name} type="button" title={c.name} aria-label={c.name} aria-pressed={on} onClick={() => setColor(key, c.name)} className={`size-8 shrink-0 cursor-pointer overflow-hidden rounded-full border border-line p-0 ${on ? "outline-2 outline-offset-2 outline-teal" : ""}`} style={s ? { background: s } : undefined}>{!s && <ShopImage product={{ ...base, image: c.image }} width={360} className="h-full w-full object-cover" fallback={<span />} />}</button>; })}<span className="ml-1 text-dim">{shade}</span></div>}
      <span className={`absolute right-3 top-3 flex gap-2 ${product ? "opacity-0 group-hover:opacity-100 focus-within:opacity-100" : ""}`}>
        {(device.category === "audio" || device.category === "mic") && <button type="button" className={small} title={tx("Bu kartı gizle")} aria-label={tx("{0} kartını gizle", device.name)} onClick={() => setHidden([...useHub.getState().hidden, device.id])}><EyeOff size={17} /></button>}
        {products.length > 0 && <button type="button" className={small} title={tx("Takılan cihazlar")} aria-label={tx("{0} için takılan cihazlar listesi", device.name)} onClick={() => setChoose(true)}><Search size={17} /></button>}
        {(pick || device.chosen) && <button type="button" className={small} title={tx("Seçimi kaldır")} aria-label={tx("{0} için seçimi kaldır", device.name)} onClick={() => { if (pick) setPick(key, null); if (device.chosen) forgetAnswer(device); }}><RotateCcw size={17} /></button>}</span>
      {!device.demo && device.id !== JACK_ID && !device.internal && <div className="flex flex-wrap items-center gap-2.5 border-t border-line px-5 py-3">
        {ask ? <>{device.maybe || nameless || !base ? <><span className="mr-1 font-semibold text-amber">{tx("Bu hangisi?")}</span>{device.maybe?.slice(0, 3).map((id) => <button key={id} type="button" className="cap" onClick={() => setWhich({ brandId: id })}>{BRANDS.find((b) => b.id === id)?.name.replace("FGG Madlions", "MADLIONS") ?? id}</button>)}<button type="button" className="cap" onClick={() => setWhich(device.brandId ? { brandId: device.brandId } : {})}>{device.maybe ? tx("Başka") : tx("Seç")}</button></>
          : <><span className="mr-1 font-semibold text-amber">{tx("Bu {0} mi?", name)}</span><button type="button" className="cap" onClick={() => answer(device, name, device.brandId)}>{tx("Evet")}</button><button type="button" className="cap" onClick={() => setWhich({})}>{tx("Değil")}</button></>}</>
          : <button type="button" className="cursor-pointer text-[13px] text-dim underline underline-offset-4 hover:text-legend" onClick={() => setWhich({})}>{tx("Yanlış mı tanındı?")}</button>}
      </div>}
      {which && <WhichOne device={device} shown={name} {...which} close={() => setWhich(null)} />}
      {choose && <ProductPicker device={device} close={() => setChoose(false)} pick={(p) => { if (device.id === JACK_ID) setPick(key, p); else { const id = BRANDS.find((b) => brandIn(p.title)?.id === b.id)?.id ?? BRANDS.find((b) => sameBrand(p, b.name))?.id ?? null; answer(device, answerName(p, id), id, p); } setChoose(false); }} />}
    </li>
  );
}
function DevicePage({ device }: { device: Peripheral }) {
  const x = useHub((s) => s.sessions[device.id]), st = x?.status as MouseState | KeyboardState | null | undefined, pick = useHub((s) => s.picks[`${device.vendorId}:${device.productId}`]);
  const own = deviceSite(device, pick), via = device.category === "keyboard" && !device.demo && device.interfaces.some((i) => i.usagePage === 0xff60 && i.usage === 0x61);
  const fromStore = useHub((s) => s.fromStore), found = via && (!own || own.download) ? VIA_SITE : own, site = fromStore && found?.download ? null : found, [web, setWeb] = useState(!!site?.first && !site.download);
  const link = linkState({ present: true, transport: device.transport, online: st?.online ?? null, connection: st?.connection });
  const name = pick ? shortTitle(pick) : liveName(device, st?.name);
  // Uygulamanın kendi sürücüsü bu modele bağlanamazsa üreticinin sayfası kendiliğinden açılır.
  const asked = useRef(false), stuck = !!site && !site.download && !!x && !x.loading && !x.client;
  useEffect(() => { if (stuck && !asked.current) { asked.current = true; setWeb(true); } }, [stuck]);
  const [common, setCommon] = useState<Site | null>(null), other = site && otherVersion(site);
  const locked = sharedId(device) && x?.kind === "mouse" && !(st as MouseState | null)?.dpiLimits;
  if (common) return <>
    <header className="mb-3 flex items-center gap-3"><h1 className="flex-1 truncate text-xl font-semibold">{name}</h1><button type="button" className="cap" onClick={() => setCommon(null)}>{tx("Geri dön")}</button><SiteReload /></header>
    <SitePage site={common} device={device} /></>;
  if (site && web) return <>
    <header className="mb-3 flex items-center gap-3"><h1 className="flex-1 truncate text-xl font-semibold">{name}</h1>{!site.first && <button type="button" className="cap" onClick={() => { asked.current = true; setWeb(false); }}>{tx("Uygulamanın kendi sayfası")}</button>}{other && <button type="button" className="cap" onClick={() => setCommon(other)}>{other.key === "fgg" ? tx("Klavyen çıkmıyorsa: V2 sayfası") : tx("Klavyen çıkmıyorsa: ilk sürüm sayfası")}</button>}<SiteReload /></header>
    <SitePage site={site} device={device} /></>;
  if (device.category === "audio") return <><div className="flex items-start gap-4"><h1 className="flex-1 text-2xl font-semibold">{name}</h1>{site && <button type="button" className="cap" onClick={() => (site.download ? void window.uph?.siteDownload(site.key) : setWeb(true))}>{site.download ? tx("{0} indirme sayfası", site.name) : tx("{0} sayfasını aç", site.name)}</button>}</div><p className="mt-1 mb-5 text-dim">{device.id === JACK_ID ? tx("3,5 mm girişte") : tx("USB ile takılı")}</p><HeadsetPage device={device} /></>;
  if (device.category === "mic") return <><h1 className="text-2xl font-semibold">{name}</h1><p className="mt-1 mb-5 text-dim">{device.vendorId ? tx("USB ile takılı") : tx("Bilgisayarın kendi girişi")}</p><MicPanel label={device.audioMatch ?? device.name} /></>;
  return (
    <>
      <header className="mb-6 flex items-start gap-4"><div className="flex-1"><h1 className="flex items-center gap-3 text-2xl font-semibold">{name}{device.demo && <Demo />}</h1><p className="mt-1 text-dim">{LINK_TEXT[link]}{st?.batteryPercent != null && tx(", pil %{0}", st.batteryPercent)}</p></div>
        {site && <button type="button" className="cap" onClick={() => (site.download ? void window.uph?.siteDownload(site.key) : setWeb(true))}>{site.download ? tx("{0} indirme sayfası", site.name) : tx("{0} sayfasını aç", site.name)}</button>}
        {device.unsure && !!x?.client && <button type="button" className="cap" onClick={() => setKind(device, device.category === "mouse" ? "keyboard" : "mouse")}>{device.category === "mouse" ? tx("Bu mouse değil, klavye") : tx("Bu klavye değil, mouse")}</button>}
        {!device.demo && <button type="button" className="cap flex items-center gap-2" onClick={() => void connect(device.id, true)}><RefreshCw size={15} className={x?.loading ? "turning" : ""} />{tx("Yeniden oku")}</button>}</header>
      {device.demo && <p className="mb-5 text-amber">{tx("Bu sanal bir cihaz. Buradaki değişiklikler gerçek donanımına yazılmaz.")}</p>}
      {locked && <p className="mb-5 max-w-[70ch] text-amber">{tx("Bu mouse'un DPI ve tuş ayarlarını Windows yalnızca üreticinin kendi programına açıyor. Buradan modeli ve pili görürsün.")}</p>}
      {!x || x.loading ? <p className="text-dim">{tx("Cihaz okunuyor…")}</p> : x.error ? <div><p className="text-red">{tx(x.error)}</p><p className="mt-1 mb-5 text-dim">{tx("Mouse kablosuzsa hareket ettirip uyandır. Üreticinin programı veya web sayfası açıksa kapat, sonra \"Yeniden oku\"ya bas.")}</p><GenericPage device={device} reason={x.error} onCommon={setCommon} /></div>
        : x.kind === "mouse" ? <MousePage device={device} session={x} /> : x.kind === "keyboard" ? <KeyboardPage device={device} session={x} /> : <GenericPage device={device} onCommon={setCommon} />}
      {locked && <div className="mt-8"><BasicPanel kind="mouse" /></div>}
    </>
  );
}
