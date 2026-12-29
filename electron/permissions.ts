import type { Session } from "electron";
import type { Way } from "./sound/mode";

/** Uygulamanın kendi ekranına verilen izinler. Kamera ve konum gibi diğer bütün istekler reddedilir. */
const ALLOWED = new Set<string>(["hid", "speaker-selection", "pointerLock", "display-capture", "clipboard-sanitized-write"]);
const MICROPHONE = "media";
/** way: o an istenen ses yakalama yolu. Yalnızca ses modu başlarken doludur; ekran görüntüsü hiçbir zaman verilmez. */
export function allowOwnScreen(session: Session, way: () => Way | null): void {
  session.setPermissionCheckHandler((_contents, permission) => ALLOWED.has(permission) || permission === MICROPHONE);
  session.setPermissionRequestHandler((_contents, permission, done, details) => {
    const types = "mediaTypes" in details ? (details.mediaTypes ?? []) : [];
    done(ALLOWED.has(permission) || (permission === MICROPHONE && types.length > 0 && types.every((t) => t === "audio")));
  });
  session.setDevicePermissionHandler(({ deviceType }) => deviceType === "hid");
  session.setDisplayMediaRequestHandler((request, done) => {
    const audio = way();
    // Chromium'un ses yolu adı olduğu gibi verilir; Electron'un tanımında yalnızca ikisi yazar.
    if (audio && request.frame) done({ video: request.frame, audio: audio as "loopback" });
    else done({});
  });
}
