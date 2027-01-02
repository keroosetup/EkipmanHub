import type { Product } from "./products";

export type Category = "mouse" | "keyboard" | "audio" | "mic" | "gamepad" | "accessory" | "display" | "mousepad";
/** Uygulamanın gösterdiği dört tür. */
export type Gear = "keyboard" | "mouse" | "audio" | "mic";
export const GEARS: readonly Gear[] = ["keyboard", "mouse", "audio", "mic"];
export const isGearCategory = (c: Category): c is Gear => (GEARS as readonly Category[]).includes(c);
/** Klavye ve mouse: HID üzerinden ayarlanan türler. */
export const isPointing = (c: Category): c is "keyboard" | "mouse" => c === "keyboard" || c === "mouse";

export type Transport = "usb-wired" | "dongle-24ghz" | "bluetooth" | "virtual-mock" | "usb";

/** node-hid'in döndürdüğü tek bir HID arayüzü. */
export interface RawHid {
  vendorId: number;
  productId: number;
  path?: string;
  serialNumber?: string;
  manufacturer?: string;
  product?: string;
  release?: number;
  interface?: number;
  usagePage?: number;
  usage?: number;
}
export interface HidPart {
  usagePage: number;
  usage: number;
  interface: number;
}

/** Takılı tek bir ürün: bütün arayüzleri tek kayıtta. */
export interface Device {
  id: string;
  vendorId: number;
  productId: number;
  name: string;
  manufacturer: string;
  serial: string;
  /** Cihazın USB'de söylediği ad, olduğu gibi. */
  told?: string;
  /** Seri numarası bilinmeseydi alacağı kimlik: eski kayıtlar buradan taşınır. */
  named?: string;
  /** Birbirinden ayırt edilemediği için tek kartta görünen cihaz sayısı (1'den çoksa). */
  bodies?: number;
  /** Aynı modelden, seri numarasıyla ayrılan bir cihaz daha takılı. */
  twin?: boolean;
  category: Category;
  transport: Transport;
  brandId: string | null;
  interfaces: HidPart[];
  /** Numarayı birden çok marka kullanıyorsa adaylar; marka bağlanınca belli olur. */
  maybe?: readonly string[];
  /** Markayı cihazın kendi adı söylüyor. */
  selfNamed?: boolean;
  /** Numarası bilinen bir modelle aynı ama kendisi başka ürün: o modelin sürücüsü bu cihaza bağlanmaz. */
  other?: boolean;
  /** Ad, yazılım sürümü ve bölümlerden çıkan parmak izi. */
  print?: string;
  /** Modeli yalnızca paylaşılan numaradan biliniyor: kesin değil, kullanıcıya sorulur. */
  doubt?: boolean;
  /** Adını kullanıcı söyledi: sürücünün okuduğu ad bunun yerine geçmez. */
  chosen?: boolean;
  /** Kullanıcının fotoğrafından seçtiği ürün. */
  photo?: Product;
  /** Türü yalnızca arayüz sırasından tahmin edildi. */
  unsure?: boolean;
  /** Girişe kulaklık takıldığı kesin değil: Windows yalnızca hoparlör ya da mikrofon diyor. */
  loose?: boolean;
  /** Dizüstünün kendi hoparlörü veya mikrofonu. */
  internal?: boolean;
  demo?: boolean;
  /** Windows'taki ses aygıtı adı. */
  audioMatch?: string;
}

export type Lod = "Low" | "Medium" | "High";

/** Bir ışığın durumu. Alanın olmaması, cihazda o özelliğin bulunmadığı anlamına gelir. */
export interface Light {
  modes: readonly string[];
  mode: string | null;
  color: string | null;
  color2?: string | null;
  brightness?: number | null;
  speed?: number | null;
  /** Yalnızca bu modlarda renk / ikinci renk / parlaklık / hız vardır. Verilmezse hepsinde vardır. */
  colorModes?: readonly string[];
  dualColorModes?: readonly string[];
  brightnessModes?: readonly string[];
  speedModes?: readonly string[];
  /** Cihazın kabul ettiği tek tek değerler. */
  brightnessLevels?: readonly number[];
  speeds?: readonly number[];
  /** Hız 0 ile bu sayı arasında serbestse. */
  speedMax?: number;
  colorTolerance?: number;
  /** Cihaz yalnızca renk tonunu tutar; rengin koyuluğu parlaklıktan ayarlanır. */
  hueOnly?: boolean;
  /** Cihaz ışığını geri bildirmez: ekrandaki değer son yazılandır. */
  blind?: boolean;
}
export interface KeyboardLight extends Light {
  direction?: string;
  directions?: readonly string[];
}
/** Mouse'un ayrı ayrı ayarlanan ışık bölgesi (logo, tekerlek gibi). */
export interface ZoneLight extends Light {
  zone: string;
}
/** Alıcının üstündeki ekran. home: boştayken gösterdiği sayfa. */
export interface DongleScreen {
  enabled: boolean;
  home: "mouse-stats" | "usb-monitor" | "media";
  doubleTap: boolean;
  width: number;
  height: number;
  slots: number;
  maxBytes: number;
  fast: boolean;
}
export interface DongleImage {
  width: number;
  height: number;
  format: "rgb565" | "png" | "jpeg" | "gif";
  data: Uint8Array;
}
export interface DpiStage {
  x: number;
  y: number;
  color?: string;
}
export interface DpiLimits {
  min: number;
  max: number;
  step: number;
  maxStages: number;
  countEditable: boolean;
  /** Cihaz istenen DPI'ı en yakın kendi değerine yuvarlıyor: geri okunan bu kadar farklı olabilir. */
  near?: number;
}

export interface MouseState {
  name: string;
  /** Mouse ayarını geri bildirmiyor: ekrandaki değerler bu uygulamadan en son yazılanlar. */
  blind?: boolean;
  /** Yalnızca bu ayarlar geri okunamıyor: ekranda son yazılan durur. */
  unread?: readonly string[];
  firmware: string[];
  online: boolean | null;
  connection: "Wired" | "Wireless" | null;
  batteryPercent: number | null;
  charging: boolean | null;
  dpi: number;
  dpiStages?: number[];
  dpiStagesY?: number[];
  dpiStageColors?: string[];
  activeDpiStage?: number;
  separateAxes?: boolean;
  dpiLimits?: DpiLimits;
  pollingRateHz: number;
  pollingRates: number[];
  lod: Lod | null;
  lods: Lod[];
  lodLabels?: Partial<Record<Lod, string>>;
  debounceMs?: number | null;
  debounceMax?: number;
  debounceOptions?: readonly number[];
  sleepSeconds?: number | null;
  sleepOptions?: readonly number[];
  motionSync?: boolean | null;
  angleSnapping?: boolean | null;
  rippleControl?: boolean | null;
  performanceMode?: boolean | null;
  longRangeMode?: boolean | null;
  turboMode?: boolean | null;
  buttons?: Record<string, string>;
  buttonOptions?: string[];
  lighting?: Light | null;
  zones?: ZoneLight[];
  dongleLight?: Light | null;
  dongleScreen?: DongleScreen | null;
  /** Üç küçük ışıklı alıcı: her ışığın gösterdiği bilgi. */
  dongleLamps?: number[] | null;
}
type Write<T> = (value: T) => Promise<unknown>;
export interface MouseClient {
  open?(): Promise<void>;
  close(): Promise<void>;
  readStatus(): Promise<MouseState>;
  setPollingRate?: Write<number>;
  setDpiStages?: Write<DpiStage[]>;
  setActiveDpiStage?: Write<number>;
  setLod?: Write<Lod>;
  setDebounce?: Write<number>;
  setSleep?: Write<number>;
  setMotionSync?: Write<boolean>;
  setAngleSnapping?: Write<boolean>;
  setRippleControl?: Write<boolean>;
  setPerformanceMode?: Write<boolean>;
  setLongRangeMode?: Write<boolean>;
  setTurboMode?: Write<boolean>;
  setButton?(button: string, action: string): Promise<unknown>;
  setLighting?: Write<Light>;
  setZone?: Write<ZoneLight>;
  setDongleLight?: Write<Light>;
  setDongleLamps?: Write<number[]>;
  setDongleScreen?: Write<DongleScreen>;
  readDongleImages?(on?: (done: number) => void): Promise<DongleImage[]>;
  writeDongleImages?(images: DongleImage[], on?: (done: number) => void): Promise<unknown>;
  clearDongleImages?(): Promise<unknown>;
}

export interface RapidTrigger {
  enabled: boolean;
  press: number;
  release: number;
}
export interface KeySetting {
  travel: number;
  rt: RapidTrigger;
  color?: string;
}
export type SocdMode = "last" | "neutral" | "first";
export interface SocdPair {
  a: string;
  b: string;
  mode: SocdMode;
}
export interface Range {
  min: number;
  max: number;
  step: number;
}
export interface DeadZone {
  top: number;
  bottom: number;
}
export interface KeyboardState {
  name: string;
  firmware: string[];
  connection: "Wired" | "Wireless" | null;
  online: boolean | null;
  batteryPercent?: number | null;
  charging?: boolean | null;
  /** Satır satır tuş kodları (HID usage); 0 = o konumda tuş yok. */
  matrix: number[][] | null;
  travelLimits: Range;
  rtLimits: Range;
  /** full: aç/kapa ve ayrı basım-bırakma; single: tek mesafe; none: bu klavyede rapid trigger ayarı yok. */
  rtMode?: "full" | "single" | "none";
  pollingRateHz?: number | null;
  pollingRates?: number[];
  sleepSeconds?: number | null;
  sleepOptions?: readonly number[];
  deadZone?: DeadZone | null;
  gameMode?: boolean | null;
  light?: KeyboardLight | null;
  socd?: SocdPair[];
}
export interface KeyWrite {
  id: string;
  travel?: number;
  rt?: RapidTrigger;
}
export interface KeyboardClient {
  open?(): Promise<void>;
  close(): Promise<void>;
  readStatus(): Promise<KeyboardState>;
  setPollingRate?: Write<number>;
  setSleep?: Write<number>;
  setDeadZone?: Write<DeadZone>;
  setGameMode?: Write<boolean>;
  setLight?: Write<KeyboardLight>;
  /** Renk seçilirken klavyede anında gösterir; kalıcı kaydetmez. */
  previewLight?: Write<Light>;
  /** Yalnızca ışığı okur; bütün durumu okumaktan çok daha kısa sürer. */
  readLight?(): Promise<KeyboardLight | null | undefined>;
  readKey?(row: number, col: number): Promise<KeySetting>;
  setKeyTravel?(row: number, col: number, mm: number): Promise<unknown>;
  setKeyRapidTrigger?(row: number, col: number, rt: RapidTrigger): Promise<unknown>;
  setKeyColor?(row: number, col: number, color: string): Promise<unknown>;
  /** Bütün tuşları tek seferde okuyup yazan klavyeler. */
  readKeys?(): Promise<Record<string, KeySetting>>;
  writeKeys?(list: KeyWrite[]): Promise<unknown>;
  setSocd?: Write<SocdPair[]>;
}

export interface MacroEvent {
  type: "down" | "up";
  key: string;
  delayMs: number;
}
export interface Macro {
  id: string;
  name: string;
  events: MacroEvent[];
}
