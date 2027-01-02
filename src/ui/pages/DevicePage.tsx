import { RefreshCw } from "lucide-react";
import { useEffect, useState, type ComponentProps } from "react";
import { JACK_ID } from "../../shared/audio-devices";
import { sharkReceiver } from "../../shared/enumerate";
import { tx } from "../../shared/i18n";
import { otherVersion, VIA_SITE, type Site } from "../../shared/sites";
import { isPointing, type Device } from "../../shared/types";
import { deviceSite, pickOf } from "../../state/devices";
import { useHub, type LiveSession } from "../../state/hub";
import { linkState, LINK_TEXT } from "../../state/link";
import { shownName } from "../../state/names";
import { connect, offersNothing } from "../../state/sessions";
import { Demo } from "../parts/basic";
import { Tabs } from "../parts/Tabs";
import { GenericPage, KindButton } from "./GenericPage";
import { HeadsetPage } from "./HeadsetPage";
import { KeyboardPage } from "./KeyboardPage";
import { MicPanel } from "./MicPanel";
import { MousePage } from "./MousePage";
import { ProgramPage } from "./ProgramPage";
import { SitePage, SiteTools } from "./SitePage";

/** VIA / Vial klavyeleri bu arayüzü bildirir. */
const VIA_PAGE = 0xff60;
const VIA_USAGE = 0x61;
const speaksVia = (d: Device): boolean => d.category === "keyboard" && !d.demo && d.interfaces.some((i) => i.usagePage === VIA_PAGE && i.usage === VIA_USAGE);
/** Bu cihazın üretici arayüzü: ayar sayfası veya programı. */
function useSite(device: Device): Site | null {
  const own = useHub((s) => deviceSite(device, pickOf(s, device)));
  return speaksVia(device) && (!own || own.download) ? VIA_SITE : own;
}

type DeviceTab = "own" | "maker";
const DEVICE_TABS = [
  ["own", tx("EkipmanHub Ayarları")],
  ["maker", tx("Üretici Ayarı")],
] as const;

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
  const page = other ?? (web ? site : null);
  const { id } = device;
  // Oturumu kapanmış bir cihazın sayfası "okunuyor" yazısında kalmasın.
  useEffect(() => {
    if (!session && !page) void connect(id);
  }, [id, session, page]);

  // Sekmeler yalnızca üreticinin de bir arayüzü varsa görünür.
  const tabs = site && !other && (
    <div className={page ? "mb-3" : "mb-6"}>
      <Tabs<DeviceTab>
        tabs={DEVICE_TABS}
        tab={web ? "maker" : "own"}
        onTab={(t) => {
          // Sekmeyi kullanıcı seçti: cihaz sonradan okunamasa da üreticinin sayfası önüne atlamaz.
          setAsked(true);
          setWeb(t === "maker");
        }}
      />
    </div>
  );
  if (page) {
    const twin = other ? null : otherVersion(page);
    return (
      <>
        <header className="mb-3 flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{name}</h1>
          {other && (
            <button type="button" className="cap" onClick={() => setOther(null)}>
              {tx("Geri dön")}
            </button>
          )}
          {twin && (
            <button type="button" className="cap" onClick={() => setOther(twin)}>
              {twin.key === "fgg" ? tx("Klavyen çıkmıyorsa: V2 sayfası") : tx("Klavyen çıkmıyorsa: ilk sürüm sayfası")}
            </button>
          )}
          {!page.download && <SiteTools site={page} />}
        </header>
        {tabs}
        {page.download ? <ProgramPage key={page.key} site={page} device={device} /> : <SitePage site={page} device={device} />}
      </>
    );
  }
  if (device.category === "audio") {
    return (
      <>
        <h1 className="text-2xl font-semibold">{name}</h1>
        <p className="mt-1 mb-5 text-dim">{device.id === JACK_ID ? tx("3,5 mm girişte") : tx("USB ile takılı")}</p>
        {tabs}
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
      <Header device={device} session={session} name={name} />
      {(device.bodies || device.twin) && (
        <p className="mb-5 max-w-[70ch] text-amber">
          {device.bodies
            ? tx("Bu modelden {0} tane takılı ve seri numaraları olmadığı için birbirinden ayırt edilemiyor. Ayar yaparken yalnızca birini takılı bırak.", device.bodies)
            : tx("Bu modelden bir tane daha takılı. Ayarın hangisine gideceği kesin değil: ayar yaparken ötekini çıkar.")}
        </p>
      )}
      {tabs}
      <Body device={device} session={session} maker={site} onMaker={() => setWeb(true)} onCommon={setOther} />
    </>
  );
}
interface PageProps {
  device: Device;
  session: LiveSession | undefined;
}
function Header({ device, session, name }: PageProps & { name: string }) {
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
function Body({ device, session, ...links }: PageProps & Pick<ComponentProps<typeof GenericPage>, "maker" | "onMaker" | "onCommon">) {
  // Üreticinin sayfası öncelikliyse uygulama bu cihaza hiç bağlanmaz: beklenecek bir okuma yoktur.
  if (!session && links.maker?.first) return <GenericPage device={device} {...links} />;
  if (!session || session.loading) return <p className="text-dim">{tx("Cihaz okunuyor…")}</p>;
  if (session.error) {
    return (
      <div>
        <p className="text-red">{session.error}</p>
        <p className="mt-1 mb-5 text-dim">{tx('Mouse kablosuzsa hareket ettirip uyandır. Üreticinin programı veya web sayfası açıksa kapat, sonra "Yeniden oku"ya bas.')}</p>
        <GenericPage device={device} reason={session.error} {...links} />
      </div>
    );
  }
  // Ortak alıcıdaki bazı mouse'lar yalnızca modelini ve pilini okutur.
  const locked = sharkReceiver(device) && session.kind === "mouse" && !session.status.dpiLimits;
  if (session.kind === "none" || (offersNothing(session) && !locked)) return <GenericPage device={device} {...links} />;
  return (
    <>
      {device.demo && <p className="mb-5 text-amber">{tx("Bu sanal bir cihaz. Buradaki değişiklikler gerçek donanımına yazılmaz.")}</p>}
      {locked && <p className="mb-5 max-w-[70ch] text-amber">{tx("Bu mouse'un DPI ve tuş ayarlarını Windows yalnızca üreticinin kendi programına açıyor. Buradan modeli ve pili görürsün.")}</p>}
      {session.kind === "mouse" ? <MousePage device={device} session={session} /> : <KeyboardPage device={device} session={session} />}
    </>
  );
}
