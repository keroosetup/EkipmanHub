import { createRoot } from "react-dom/client";
import { start } from "./core/store";
import { App } from "./ui/App";
import { Guard } from "./ui/Guard";
import { warmImages } from "./ui/ShopImage";
import "./styles.css";
import { startTheme } from "./core/theme";
import { watch } from "./core/log";
watch();
startTheme();
// Görseller, ürün listesi ve takılı cihazlar diskten okunur, sonra ilk kare çizilir: kartlar boş görünüp sonradan dolmaz.
await Promise.race([Promise.all([warmImages(), start()]), new Promise((done) => setTimeout(done, 1500))]);
createRoot(document.getElementById("root")!).render(<Guard><App /></Guard>);
// Pencere, kartlardaki görseller çözüldükten sonra gösterilir (en geç ana süreçteki süre dolunca).
await new Promise((done) => setTimeout(done, 60));
await Promise.race([Promise.all([...document.images].map((i) => i.decode().catch(() => undefined))), new Promise((done) => setTimeout(done, 900))]);
setTimeout(() => window.uph?.ready(), 40);
