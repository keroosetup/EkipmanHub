/** Görseller yalnızca mağazaların kendi görsel sunucularından iner. */
const SHOPIFY = "cdn.shopify.com";
const VORTECH_HOST = "storage.googleapis.com";
const INCA_HOST = "incatech.net";
const INCA_FOLDER = "/assets/images/products/";
const VORTECH_FOLDER = "/beekod-backup-bucket/vortech/products/";
export function isImage(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    return u.hostname === SHOPIFY || (u.hostname === VORTECH_HOST && u.pathname.startsWith(VORTECH_FOLDER)) || (u.hostname === INCA_HOST && u.pathname.startsWith(INCA_FOLDER));
  } catch {
    return false;
  }
}
