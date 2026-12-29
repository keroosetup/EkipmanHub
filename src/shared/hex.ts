/** USB numaraları her yerde dört haneli küçük harf onaltılık yazılır. */
export const hex4 = (n: number): string => n.toString(16).padStart(4, "0");
export interface UsbId {
  vendorId: number;
  productId: number;
}
/** "0951:16a4" */
export const usbKey = (d: UsbId): string => `${hex4(d.vendorId)}:${hex4(d.productId)}`;
/** Eski sürümlerin kayıtlarda kullandığı onluk anahtar: "2385:5796" */
export const pairKey = (d: UsbId): string => `${d.vendorId}:${d.productId}`;
