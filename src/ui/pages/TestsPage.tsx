import { useState } from "react";
import { tx } from "../../shared/i18n";
import { Tabs } from "../parts/Tabs";
import { AudioTest } from "./AudioTest";
import { ClickTest } from "./ClickTest";
import { KeyTest } from "./KeyTest";
import { RateTest } from "./RateTest";

const TABS = [
  ["rate", tx("Polling hızı")],
  ["click", tx("Çift tıklama")],
  ["keys", tx("Klavye")],
  ["audio", tx("Ses")],
] as const;
type Tab = (typeof TABS)[number][0];
export function TestsPage() {
  const [tab, setTab] = useState<Tab>("rate");
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">{tx("Testler")}</h1>
      <p className="mb-5 text-dim">{tx("Her markayla çalışır, sürücü gerekmez.")}</p>
      <Tabs<Tab> tabs={TABS} tab={tab} onTab={setTab} />
      <div key={tab} className="tab-in pt-5">
        {tab === "rate" && <RateTest />}
        {tab === "click" && <ClickTest />}
        {tab === "keys" && <KeyTest />}
        {tab === "audio" && <AudioTest />}
      </div>
    </>
  );
}
