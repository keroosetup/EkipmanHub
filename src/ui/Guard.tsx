import { Component, type ReactNode } from "react";
import { tx } from "../core/dil";

/** Beklenmeyen bir ekran hatasında pencere boş kalmasın: ne olduğu yazar, yeniden açma düğmesi çıkar. */
export class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="grid h-full place-items-center p-8"><div className="text-center"><h1 className="text-xl font-semibold">{tx("Ekranda bir sorun oldu")}</h1><p className="mt-1 text-dim">{tx("Cihazlarının ayarları değişmedi. Ekranı yeniden açman yeter.")}</p>
      <button type="button" className="cap cap-main mt-5" onClick={() => window.uph?.reload()}>{tx("Ekranı yeniden aç")}</button></div></div>;
  }
}
