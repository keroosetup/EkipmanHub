import { useState } from "react";
import { errorText } from "../shared/errors";
import { tx } from "../shared/i18n";
import type { UpdateState } from "../shared/release";
import { call } from "../state/desktop";
import { notify, setHub, useHub } from "../state/hub";
import { trouble } from "../state/log";

/** Kullanıcının yapacağı bir şey var: yeniden başlatmak, kurmak veya Store'dan almak. */
const waiting = (u: UpdateState): boolean => u.state === "ready" || u.state === "setup" || u.state === "store";
const check = async (): Promise<void> => {
  try {
    setHub({ update: await call("update:check") });
  } catch (e) {
    trouble("Güncelleme", errorText(e));
    setHub({ update: { state: "error" } });
  }
};
const apply = async (): Promise<void> => {
  setHub({ updating: true });
  try {
    await call("update:apply");
  } catch (e) {
    notify(errorText(e), "bad");
  }
};
function buttonText(u: UpdateState): string {
  if (u.state === "store") return u.version ? tx("{0} sürümüne güncelle", u.version) : tx("Güncelle");
  return u.state === "ready" ? tx("{0} hazır, yeniden başlat", u.version) : tx("{0} sürümünü indir ve kur", u.version);
}
/** Yalnızca yapılacak bir şey varken görünür. */
function UpdateButton({ short }: { short?: boolean }) {
  const u = useHub((s) => s.update);
  const [busy, setBusy] = useState(false);
  if (!waiting(u)) return null;
  const start = async (): Promise<void> => {
    setBusy(true);
    await apply();
    setBusy(false);
  };
  return (
    <button type="button" className="cap cap-main shrink-0" disabled={busy} title={u.notes?.join("\n")} onClick={() => void start()}>
      {short ? tx("Güncelle") : buttonText(u)}
    </button>
  );
}
const STRIP = "flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-line bg-cap px-6 py-3";
/** Ayarları açmaya gerek kalmadan yeni sürümü haber verir; "Sonra" denirse bu sürüm için kapanır. */
export function UpdateBanner() {
  const u = useHub((s) => s.update);
  const started = useHub((s) => s.updating);
  const [later, setLater] = useState("");
  const key = `${u.state}${u.version ?? ""}`;
  if (started && (u.state === "loading" || u.state === "error" || u.state === "checking")) {
    const text = {
      loading: tx("{0} indiriliyor, %{1}", u.version ?? "", u.percent ?? 0),
      checking: tx("Bakılıyor…"),
      error: tx("Güncelleme indirilemedi. İnternetini denetleyip yeniden dene."),
    }[u.state];
    return (
      <section role="status" className={STRIP}>
        <b className="min-w-0 flex-1 text-base">{text}</b>
        {u.state === "error" && (
          <button type="button" className="cap cap-main shrink-0" onClick={() => void check()}>
            {tx("Yeniden dene")}
          </button>
        )}
      </section>
    );
  }
  if (!waiting(u) || later === key) return null;
  return (
    <section role="alert" className={STRIP}>
      <b className="min-w-0 flex-1 text-base">{tx("Yeni Güncelleme mevcut")}</b>
      <UpdateButton short />
      <button type="button" className="cursor-pointer rounded-md px-3 py-1.5 text-dim hover:text-legend" onClick={() => setLater(key)}>
        {tx("Sonra")}
      </button>
    </section>
  );
}
function infoText(u: UpdateState): string {
  switch (u.state) {
    case "idle":
      return "";
    case "checking":
      return tx("Bakılıyor…");
    case "latest":
      return tx("En güncel sürümü kullanıyorsun.");
    case "loading":
      return u.version ? tx("{0} indiriliyor, %{1}", u.version, u.percent ?? 0) : tx("Yeni sürüm indiriliyor, %{0}", u.percent ?? 0);
    case "ready":
      return tx("{0} indi. Yeniden başlatınca açılır.", u.version);
    case "setup":
      return tx("{0} çıktı. Bu sürüm yeniden kurulum istiyor.", u.version);
    case "store":
      return tx("Yeni sürüm çıktı. Güncelle'ye basınca buradan kurulur. Kurulum bitince uygulama kapanabilir, yeniden açman yeter.");
    case "error":
      return tx("Güncelleme bilgisine ulaşılamadı. İnternetini denetleyip yeniden dene.");
  }
}
/** Ayarlar menüsündeki sürüm bölümü. */
export function UpdateInfo() {
  const u = useHub((s) => s.update);
  const version = useHub((s) => s.version);
  const busy = u.state === "checking" || u.state === "loading";
  const text = infoText(u);
  const notes = u.state === "ready" || u.state === "setup" ? (u.notes ?? []) : [];
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p>{tx("Sürüm {0}", version)}</p>
      {text && (
        <p role="status" className="text-[13px] text-dim">
          {text}
        </p>
      )}
      {notes.length > 0 && (
        <ul className="mt-1 list-disc pl-4 text-[13px] text-dim">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <UpdateButton />
        <button type="button" className="cap" disabled={busy} onClick={() => void check()}>
          {tx("Güncelleme denetle")}
        </button>
      </div>
    </div>
  );
}
