// Deneme paketi: asıl uygulamanın yanına kurulan ayrı bir program. Kimseye yayınlanmaz. Önce `npm run build` gerekir.
import { Arch, build, Platform } from "electron-builder";
import { copyFileSync, rmSync } from "node:fs";

const NAME = "EkipmanHub Deneme";
const ENTRY = "dist-electron/deneme.cjs";
copyFileSync("deneme/baslat.cjs", ENTRY);
try {
  const files = await build({
    targets: Platform.WINDOWS.createTarget("nsis", Arch.x64),
    publish: "never",
    config: {
      appId: "com.kokpit.app.deneme",
      productName: NAME,
      extraMetadata: { name: "ekipmanhub-deneme", productName: NAME, main: ENTRY },
      directories: { output: "release/deneme" },
      nsis: {
        oneClick: true,
        allowToChangeInstallationDirectory: false,
        shortcutName: NAME,
        uninstallDisplayName: NAME,
        artifactName: `${NAME}.exe`,
        include: "deneme/kurulum.nsh",
      },
    },
  });
  console.log(files.join("\n"));
} finally {
  rmSync(ENTRY, { force: true });
}
