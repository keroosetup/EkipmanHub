import { Fan, LayoutGrid, ListVideo, Settings, Stethoscope, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { tx } from "../shared/i18n";
import type { Device } from "../shared/types";
import { useHub } from "../state/hub";
import { shownName } from "../state/names";
import { closeTab, goTo, openDevice } from "../state/view";
import { ProblemDialog } from "./dialogs/Report";
import { SettingsMenu } from "./SettingsMenu";
import { useDevices } from "./use-devices";

const PAGES: readonly (readonly ["tests" | "macros" | "case" | "catalog", string, LucideIcon])[] = [
  ["tests", tx("Testler"), Stethoscope],
  ["macros", tx("Makrolar"), ListVideo],
  ["case", tx("Kasa ve fanlar"), Fan],
  ["catalog", tx("Markalar"), LayoutGrid],
];
const iconClass = (on: boolean): string => `icon grid size-9 cursor-pointer place-items-center rounded-md ${on ? "bg-cap text-teal" : "text-dim hover:bg-cap/60 hover:text-legend"}`;
/** Uygulamanın simgesi: üç klavye tuşundan E. */
const Logo = () => (
  <svg viewBox="0 0 16 16" className="size-[22px]" aria-hidden="true">
    <path fill="#1d1e21" stroke="#44464d" strokeWidth=".6" d="M.3.3h15.4v15.4H.3z" />
    <path fill="#fff" d="M4 3.2h8v2.5H4zM4 6.75h5.4v2.5H4zM4 10.3h8v2.5H4z" />
  </svg>
);
export function TopBar() {
  const page = useHub((s) => s.view.page);
  const [problem, setProblem] = useState(false);
  return (
    <header className="flex h-14 min-w-0 items-center gap-3 bg-tray px-4">
      <button
        type="button"
        className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 font-bold [font-stretch:118%] ${page === "home" ? "text-teal" : "hover:text-teal"}`}
        onClick={() => goTo({ page: "home" })}
      >
        <Logo />
        EkipmanHub
      </button>
      <DeviceTabs />
      <div className="flex shrink-0 gap-1">
        {PAGES.map(([id, text, Icon]) => (
          <button key={id} type="button" title={text} aria-label={text} className={iconClass(page === id)} onClick={() => goTo({ page: id })}>
            <Icon size={19} />
          </button>
        ))}
        <SettingsButton onReport={() => setProblem(true)} />
      </div>
      {problem && <ProblemDialog close={() => setProblem(false)} />}
    </header>
  );
}
/** Açık cihazlar, tarayıcı sekmeleri gibi yan yana. */
function DeviceTabs() {
  const view = useHub((s) => s.view);
  const tabs = useHub((s) => s.tabs);
  const devices = useDevices();
  const bar = useRef<HTMLElement>(null);
  // Çok cihaz açıkken seçili sekme hep görünür.
  useEffect(() => {
    if (view.page === "device" && tabs.includes(view.id)) bar.current?.querySelector("[aria-current]")?.parentElement?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [view, tabs]);
  return (
    <nav
      ref={bar}
      aria-label={tx("Açık cihazlar")}
      className="tabbar flex min-w-0 flex-1 gap-2 overflow-x-auto"
      onWheel={(e) => {
        e.currentTarget.scrollLeft += e.deltaY;
      }}
    >
      {tabs.map((id) => {
        const device = devices.find((d) => d.id === id);
        return device && <DeviceTab key={id} device={device} on={view.page === "device" && view.id === id} />;
      })}
    </nav>
  );
}
function DeviceTab({ device, on }: { device: Device; on: boolean }) {
  const title = useHub((s) => shownName(device, s));
  return (
    <span className={`pop-in flex shrink-0 items-center rounded-md transition-colors ${on ? "bg-cap" : "bg-desk"}`}>
      <button type="button" className="max-w-52 cursor-pointer truncate py-1.5 pl-3" aria-current={on ? "page" : undefined} onClick={() => openDevice(device.id)}>
        {title}
      </button>
      <button type="button" className="cursor-pointer p-2 text-dim hover:text-legend" aria-label={tx("{0} sekmesini kapat", title)} onClick={() => closeTab(device.id)}>
        <X size={14} />
      </button>
    </span>
  );
}
/** Menü, dışına tıklayınca veya Esc'ye basınca kapanır. */
function SettingsButton({ onReport }: { onReport(): void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e: PointerEvent): void => {
      if (e.target instanceof Node && !box.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" title={tx("Program ayarları")} aria-label={tx("Program ayarları")} aria-expanded={open} className={iconClass(open)} onClick={() => setOpen(!open)}>
        <Settings size={19} />
      </button>
      {open && (
        <SettingsMenu
          onReport={() => {
            setOpen(false);
            onReport();
          }}
        />
      )}
    </div>
  );
}
