import type { ReactNode } from "react";
import { pairKey } from "../shared/hex";
import { tx } from "../shared/i18n";
import { useHub, type View } from "../state/hub";
import { notPlugged } from "../state/known";
import { CatalogPage } from "./pages/CatalogPage";
import { DevicePage } from "./pages/DevicePage";
import { HomePage } from "./pages/HomePage";
import { MacroPage } from "./pages/MacroPage";
import { TestsPage } from "./pages/TestsPage";
import { Guard } from "./parts/Guard";
import { TopBar } from "./TopBar";
import { UpdateBanner } from "./Update";
import { useDevices } from "./use-devices";

/** Her sayfa kendi kaydırma yeriyle ve kendi hata korumasıyla açılır. */
const viewKey = (v: View): string => (v.page === "device" ? v.id : v.page);
export function App() {
  const view = useHub((s) => s.view);
  /** Üretici sayfası açıkken içerik pencerenin tamamını kullanır. */
  const wide = useHub((s) => !!s.site);
  return (
    <div className="grid h-full grid-rows-[auto_auto_1fr]">
      <TopBar />
      <div>
        <UpdateBanner />
        {wide && <Notice strip />}
      </div>
      <main key={viewKey(view)} className={wide ? "min-h-0 overflow-hidden px-4 py-4" : "overflow-y-auto px-8 py-8"}>
        <Guard>
          {view.page === "home" ? (
            <HomePage />
          ) : (
            <div className={`page-in ${wide ? "flex h-full flex-col" : "mx-auto max-w-[1080px]"}`}>
              <Page view={view} />
            </div>
          )}
        </Guard>
      </main>
      {!wide && <Notice />}
    </div>
  );
}
function Page({ view }: { view: Exclude<View, { page: "home" }> }): ReactNode {
  if (view.page === "tests") return <TestsPage />;
  if (view.page === "catalog") return <CatalogPage />;
  if (view.page === "macros") return <MacroPage />;
  return <DeviceView id={view.id} />;
}
/** "audio:0951:16a4" → "2385:5796": çıkarılmış cihazın kayıttaki anahtarı. */
function knownKey(id: string): string {
  const [vendorId, productId] = id
    .replace(/^(audio|mic):/, "")
    .split(":")
    .slice(0, 2)
    .map((h) => parseInt(h, 16));
  return pairKey({ vendorId: vendorId ?? 0, productId: productId ?? 0 });
}
function DeviceView({ id }: { id: string }) {
  const device = useDevices().find((d) => d.id === id);
  const gone = useHub((s) => s.known.find((k) => k.key === knownKey(id))?.category);
  if (device) return <DevicePage device={device} />;
  return (
    <div className="rounded-lg bg-tray p-8">
      <h1 className="text-xl font-semibold">{notPlugged(gone)}</h1>
      <p className="mt-1 text-dim">{tx("Tekrar takınca bu sayfa kendiliğinden açılır.")}</p>
    </div>
  );
}
/** Kısa haber. Üretici sayfası pencerenin üstünü örttüğü için o açıkken sayfanın üstünde bir şerit olarak görünür. */
function Notice({ strip }: { strip?: boolean }) {
  const notice = useHub((s) => s.notice);
  if (!notice) return null;
  const tone = notice.tone === "bad" ? "bg-red" : "bg-legend";
  if (strip) {
    return (
      <p role="status" className={`px-6 py-2.5 text-center font-medium text-desk ${tone}`}>
        {notice.text}
      </p>
    );
  }
  return (
    <div role="status" className={`toast-in fixed bottom-6 left-1/2 max-w-xl -translate-x-1/2 rounded-md px-4 py-2.5 font-medium text-desk shadow-lg ${tone}`}>
      {notice.text}
    </div>
  );
}
