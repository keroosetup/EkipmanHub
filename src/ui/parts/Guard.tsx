import { Component, type ReactNode } from "react";
import { tx } from "../../shared/i18n";
import { tell } from "../../state/desktop";
import { trouble } from "../../state/log";

/** Beklenmeyen bir ekran hatasında pencere boş kalmasın: ne olduğu yazar, yeniden açma düğmesi çıkar. Her sayfa ayrı korunur. */
export class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(error: unknown): void {
    trouble("Çöken ekran", error);
  }
  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid h-full place-items-center p-8">
        <div className="text-center">
          <h1 className="text-xl font-semibold">{tx("Ekranda bir sorun oldu")}</h1>
          <p className="mt-1 text-dim">{tx("Cihazlarının ayarları değişmedi. Ekranı yeniden açman yeter.")}</p>
          <button type="button" className="cap cap-main mt-5" onClick={() => tell("reload")}>
            {tx("Ekranı yeniden aç")}
          </button>
        </div>
      </div>
    );
  }
}
