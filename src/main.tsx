import { createRoot } from "react-dom/client";
import { warmPhotos } from "./photo/photos";
import { pause } from "./shared/errors";
import { lang } from "./shared/i18n";
import { startBackdrop } from "./state/backdrop";
import { tell } from "./state/desktop";
import { trouble, watchErrors } from "./state/log";
import { start } from "./state/start";
import { startTheme } from "./state/theme";
import { App } from "./ui/App";
import { Guard } from "./ui/parts/Guard";
import "./ui/styles.css";

const FIRST_DATA = 1500;
const FIRST_IMAGES = 900;
const PAINT = 60;
const SETTLE = 40;

watchErrors();
startTheme();
document.documentElement.lang = lang();
// Görseller, ürün listesi ve takılı cihazlar diskten okunur, sonra ilk kare çizilir: kartlar boş görünüp sonradan dolmaz.
const ready = Promise.all([warmPhotos(), start(), startBackdrop()]).catch((e: unknown) => trouble("Açılış", e));
await Promise.race([ready, pause(FIRST_DATA)]);
const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <Guard>
      <App />
    </Guard>,
  );
}
// Pencere, kartlardaki görseller çözüldükten sonra gösterilir (en geç ana süreçteki süre dolunca).
await pause(PAINT);
const images = [...document.images].map((image) => image.decode().catch(() => undefined));
await Promise.race([Promise.all(images), pause(FIRST_IMAGES)]);
await pause(SETTLE);
tell("ui:ready");
