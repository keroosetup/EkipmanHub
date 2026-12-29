import { RefreshCw } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { JACK_ID } from "../../shared/audio-devices";
import { sharkReceiver } from "../../shared/enumerate";
import { tx } from "../../shared/i18n";
import { otherVersion, VIA_SITE, type Site } from "../../shared/sites";
import { isPointing, type Device } from "../../shared/types";
import { tryCall } from "../../state/desktop";
import { deviceSite, pickOf } from "../../state/devices";
import { useHub, type LiveSession } from "../../state/hub";
import { linkState, LINK_TEXT } from "../../state/link";
import { shownName } from "../../state/names";
import { connect } from "../../state/sessions";
import { Demo } from "../parts/basic";
import { BasicPanel } from "./BasicPanel";
import { GenericPage, KindButton } from "./GenericPage";
import { HeadsetPage } from "./HeadsetPage";
import { KeyboardPage } from "./KeyboardPage";
import { MicPanel } from "./MicPanel";
import { MousePage } from "./MousePage";
import { SitePage, SiteReload } from "./SitePage";

/** VIA / Vial klavyeleri bu arayüzü bildirir. */
const VIA_PAGE = 0xff60;
const VIA_USAGE = 0x61;
const speaksVia = (d: Device): boolean => d.category === "keyboard" && !d.demo && d.interfaces.some((i) => i.usagePage === VIA_PAGE && i.usage === VIA_USAGE);
/** Bu cihazın üretici sayfası. Store sürümünden program indirme sayfası açılmaz. */
function useSite(device: Device): Site | null {
  const own = useHub((s) => deviceSite(device, pickOf(s, device)));
  const fromStore = useHub((s) => s.fromStore);
  const site = speaksVia(device) && (!own || own.download) ? VIA_SITE : own;
  return fromStore && site?.download ? null : site;
}

export function DevicePage({ device }: { device: Device }) {
  const session = useHub((s) => s.sessions[device.id]);
  const name = useHub((s) => shownName(device, s));
  const site = useSite(device);
  const [web, setWeb] = useState(false);
  /** Üretici sayfası bir kez kendiliğinden açıldı ya da kullanıcı seçimini yaptı. */
  const [asked, setAsked] = useState(false);
  /** Kullanıcının denemek için açtığı ortak veya öbür sürümün sayfası. */
  const [other, setOther] = useState<Site | null>(null);

  // Uygulamanın kendi sürücüsü bu modele bağlanamazsa üreticinin sayfası kendiliğinden açılır. Kulaklığın ayarı hep uygulamadadır.
  const failed = !!session && !session.loading && !session.client;
  if (site && !site.download && !asked && (site.first || (failed && isPointing(device.category)))) {
    setAsked(true);
    setWeb(true);
  }
  const page = other ?? (web && site && !site.download ? site : null);
  const { id } = device;
  // Oturumu kapanmış bir cihazın sayfası "okunuyor" yazısında kalmasın.
  useEffect(() => {
    if (!session && !page) void connect(id);
  }, [id, session, page]);

  if (page) {
    const twin = other ? null : otherVersion(page);
    return (
      <>
        <header className="mb-3 flex items-center gap-3">
          <h1 className="flex-1 truncate text-xl font-semibold">{name}</h1>
          {other && (
            <button type="button" className="cap" onClick={() => setOther(null)}>
              {tx("Geri dön")}
            </button>
          )}
          {!other && !page.first && (
            <button type="button" className="cap" onClick={() => setWeb(false)}>
              {tx("Uygulamanın kendi sayfası")}
            </button>
          )}
          {twin && (
            <button type="button" className="cap" onClick={() => setOther(twin)}>
              {twin.key === "fgg" ? tx("Klavyen çıkmıyorsa: V2 sayfası") : tx("Klavyen çıkmıyorsa: ilk sürüm sayfası")}
            </button>
          )}
          <SiteReload />
        </header>
        <SitePage site={page} device={device} />
      </>
    );
  }
  const siteButton = site && <SiteButton site={site} onOpen={() => setWeb(true)} />;
  if (device.category === "audio") {
    return (
      <>
        <div className="flex items-start gap-4">
          <h1 className="flex-1 text-2xl font-semibold">{name}</h1>
          {siteButton}
        </div>
        <p className="mt-1 mb-5 text-dim">{device.id === JACK_ID ? tx("3,5 mm girişte") : tx("USB ile takılı")}</p>
        <HeadsetPage device={device} />
      </>
    );
  }
  if (device.category === "mic") {
    return (
      <>
        <h1 className="text-2xl font-semibold">{name}</h1>
        <p className="mt-1 mb-5 text-dim">{device.vendorId ? tx("USB ile takılı") : tx("Bilgisayarın kendi girişi")}</p>
        <MicPanel label={device.audioMatch ?? device.name} />
      </>
    );
  }
  return (
    <>
      <Header device={device} session={session} name={name}>
        {siteButton}
      </Header>
      <Body device={device} session={session} onCommon={setOther} />
    </>
  );
}
function SiteButton({ site, onOpen }: { site: Site; onOpen(): void }) {
  return (
    <button type="button" className="cap" onClick={() => (site.download ? void tryCall("site:download", undefined, site.key) : onOpen())}>
      {site.download ? tx("{0} indirme sayfası", site.name) : tx("{0} sayfasını aç", site.name)}
    </button>
  );
}
interface PageProps {
  device: Device;
  session: LiveSession | undefined;
}
function Header({ device, session, name, children }: PageProps & { name: string; children: ReactNode }) {
  const status = session?.status;
  const link = linkState({ present: true, transport: device.transport, online: status?.online ?? null, connection: status?.connection ?? null });
  return (
    <header className="mb-6 flex items-start gap-4">
      <div className="flex-1">
        <h1 className="flex items-center gap-3 text-2xl font-semibold">
          {name}
          {device.demo && <Demo />}
        </h1>
        <p className="mt-1 text-dim">
          {LINK_TEXT[link]}
          {status?.batteryPercent != null && `, ${tx("pil %{0}", status.batteryPercent)}`}
        </p>
      </div>
      {children}
      {device.unsure && !!session?.client && <KindButton device={device} />}
      {!device.demo && (
        <button type="button" className="cap flex items-center gap-2" onClick={() => void connect(device.id, true)}>
          <RefreshCw size={15} className={session?.loading ? "turning" : ""} />
          {tx("Yeniden oku")}
        </button>
      )}
    </header>
  );
}
function Body({ device, session, onCommon }: PageProps & { onCommon(site: Site): void }) {
  if (!session || session.loading) return <p className="text-dim">{tx("Cihaz okunuyor…")}</p>;
  if (session.error) {
    return (
      <div>
        <p className="text-red">{session.error}</p>
        <p className="mt-1 mb-5 text-dim">{tx('Mouse kablosuzsa hareket ettirip uyandır. Üreticinin programı veya web sayfası açıksa kapat, sonra "Yeniden oku"ya bas.')}</p>
        <GenericPage device={device} reason={session.error} onCommon={onCommon} />
      </div>
    );
  }
  if (session.kind === "none") return <GenericPage device={device} onCommon={onCommon} />;
  // Ortak alıcıdaki bazı mouse'lar yalnızca modelini ve pilini okutur.
  const locked = sharkReceiver(device) && session.kind === "mouse" && !session.status.dpiLimits;
  return (
    <>
      {device.demo && <p className="mb-5 text-amber">{tx("Bu sanal bir cihaz. Buradaki değişiklikler gerçek donanımına yazılmaz.")}</p>}
      {locked && <p className="mb-5 max-w-[70ch] text-amber">{tx("Bu mouse'un DPI ve tuş ayarlarını Windows yalnızca üreticinin kendi programına açıyor. Buradan modeli ve pili görürsün.")}</p>}
      {session.kind === "mouse" ? <MousePage device={device} session={session} /> : <KeyboardPage device={device} session={session} />}
      {locked && (
        <div className="mt-8">
          <BasicPanel kind="mouse" />
        </div>
      )}
    </>
  );
}
