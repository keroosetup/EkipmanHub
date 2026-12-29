import { errorText, PlainError } from "../src/shared/errors";
import { tx } from "../src/shared/i18n";
import type { RawHid } from "../src/shared/types";
import { host } from "./host";

const EVERY = 1500;
/** Takılı HID cihazların listesi. node-hid yalnızca LİSTELEMEK için kullanılır; bu taraf hiçbir cihaza veri yazmaz. */
export class HidList {
  /** Ekrana en son verilen liste. */
  private last = "";
  async read(): Promise<RawHid[]> {
    try {
      const list = await host.hid().devicesAsync();
      this.last = JSON.stringify(list);
      return list;
    } catch (cause) {
      throw new PlainError(tx("Windows takılı cihazların listesini vermedi. Uygulamayı kapatıp yeniden aç."), { cause });
    }
  }
  /** Liste değiştikçe haber verir. Bir bakış bitmeden yenisi başlamaz. */
  watch(tell: (list: RawHid[]) => void): void {
    const look = async (): Promise<void> => {
      try {
        const before = this.last;
        const list = await this.read();
        if (this.last !== before) tell(list);
      } catch (e) {
        console.error("Cihaz taraması:", errorText(e));
      }
      setTimeout(() => void look(), EVERY);
    };
    setTimeout(() => void look(), EVERY);
  }
}
