import { useEffect, useState } from "react";
import { tx } from "../../shared/i18n";
import { tryCall } from "../../state/desktop";
import { notify, useHub } from "../../state/hub";
import { OnOff, Row } from "../parts/basic";

/** Ses modu ve gürültü engelleme uygulama açıkken çalışır; bu yüzden açılışta başlatma burada sunulur. */
export function AtLogin() {
  const [on, setOn] = useState<boolean | null>(null);
  const fromStore = useHub((s) => s.fromStore);
  useEffect(() => {
    let live = true;
    void tryCall("login", false).then((now) => {
      if (live) setOn(now);
    });
    return () => {
      live = false;
    };
  }, []);
  if (fromStore) {
    return (
      <Row label={tx("Bilgisayarla birlikte aç")} help={tx("Açılan Windows sayfasında EkipmanHub'ın düğmesini aç.")}>
        <button type="button" className="cap" onClick={() => void tryCall("login", false, true)}>
          {tx("Windows ayarını aç")}
        </button>
      </Row>
    );
  }
  const set = async (wanted: boolean): Promise<void> => {
    const now = await tryCall("login", !wanted, wanted);
    setOn(now);
    if (now !== wanted) notify(tx("Windows bu ayarı kaydetmedi."), "bad");
  };
  return (
    <Row label={tx("Bilgisayarla birlikte aç")} help={tx("Ses modu ve gürültü engelleme EkipmanHub açıkken çalışır. Pencereyi kapatsan da sağ alttaki simgede sürer.")}>
      <OnOff label={tx("Bilgisayarla birlikte aç")} value={on === true} onPick={(v) => void set(v)} />
    </Row>
  );
}
