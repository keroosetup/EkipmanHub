import type { Product } from "./products";
export type Category = "mouse" | "keyboard" | "audio" | "gamepad" | "accessory" | "display" | "mousepad" | "mic";
export type TransportKind = "usb-wired" | "dongle-24ghz" | "bluetooth" | "virtual-mock" | "usb";
export type LinkState = "DISCONNECTED" | "DONGLE_ONLY_IDLE" | "CONNECTED_WIRELESS" | "CONNECTED_WIRED" | "UNKNOWN";

/** node-hid'in döndürdüğü tek bir HID arayüzü. */
export interface RawHid {
  vendorId: number; productId: number; path?: string; serialNumber?: string; manufacturer?: string;
  product?: string; release?: number; interface?: number; usagePage?: number; usage?: number;
}

export interface Peripheral {
  id: string;
  vendorId: number; productId: number;
  name: string; manufacturer: string; serial: string;
  category: Category;
  /** Girişe kulaklık takıldığı kesin değil: Windows yalnızca hoparlör ya da mikrofon diyor. */
  loose?: boolean;
  /** Dizüstünün kendi hoparlörü veya mikrofonu. */
  internal?: boolean;
  transport: TransportKind;
  brandId: string | null;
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
  interfaces: { usagePage: number; usage: number; interface: number }[];
  demo?: boolean;
  /** Windows\'taki ses aygıtı adı (EQ için). */
  audioMatch?: string;
}

export type Lod = "Low" | "Medium" | "High";
/** blind: cihaz ışığını geri bildirmez, ekrandaki değer son yazılandır. color2: iki renkli modların ikinci rengi. */
export interface LightingState { modes: readonly string[]; mode: string | null; color: string | null; color2?: string | null; dualColorModes?: readonly string[]; brightnessModes?: readonly string[]; blind?: boolean; brightness?: number | null; speed?: number | null; speeds?: readonly number[]; brightnessLevels?: readonly number[]; speedMax?: number; colorModes?: readonly string[]; speedModes?: readonly string[]; colorTolerance?: number; /** Cihaz yalnızca renk tonunu tutar; rengin koyuluğu parlaklıktan ayarlanır. */ hueOnly?: boolean }

/** Mouse'un ayrı ayrı ayarlanan ışık bölgesi (logo, tekerlek gibi). */
export interface ZoneLight extends LightingState { zone: string }
/** Alıcının üstündeki ekran. home: boştayken gösterdiği sayfa. */
export interface DongleScreen { enabled: boolean; home: "mouse-stats" | "usb-monitor" | "media"; doubleTap: boolean; width: number; height: number; slots: number; maxBytes: number; fast: boolean }
export interface DongleImage { width: number; height: number; format: "rgb565" | "png" | "jpeg" | "gif"; data: Uint8Array }

export interface MouseState {
  name: string; firmware: string[]; online: boolean | null;
  connection: "Wired" | "Wireless" | null;
  batteryPercent: number | null; charging: boolean | null;
  dpi: number; dpiStages?: number[]; dpiStagesY?: number[]; dpiStageColors?: string[]; activeDpiStage?: number;
  separateAxes?: boolean;
  dpiLimits?: { min: number; max: number; step: number; maxStages: number; countEditable: boolean };
  pollingRateHz: number; pollingRates: number[];
  lod: Lod | null; lods: Lod[]; lodLabels?: Partial<Record<Lod, string>>;
  debounceMs?: number | null; debounceMax?: number; debounceOptions?: readonly number[];
  sleepSeconds?: number | null; sleepOptions?: readonly number[];
  motionSync?: boolean | null; angleSnapping?: boolean | null; rippleControl?: boolean | null;
  performanceMode?: boolean | null; longRangeMode?: boolean | null; turboMode?: boolean | null;
  buttons?: Record<string, string>; buttonOptions?: string[];
  dongleLight?: LightingState | null; lighting?: LightingState | null; zones?: ZoneLight[];
  dongleScreen?: DongleScreen | null; /** Üç küçük ışıklı alıcı: her ışığın gösterdiği bilgi. */ dongleLamps?: number[] | null;
}

export interface MouseClient {
  open?(): Promise<void>;
  close(): Promise<void>;
  readStatus(): Promise<MouseState>;
  setPollingRate?(hz: number): Promise<unknown>;
  setDpiStages?(stages: { x: number; y: number; color?: string }[]): Promise<unknown>;
  setActiveDpiStage?(index: number): Promise<unknown>;
  setLod?(lod: Lod): Promise<unknown>;
  setDebounce?(ms: number): Promise<unknown>;
  setSleep?(seconds: number): Promise<unknown>;
  setMotionSync?(on: boolean): Promise<unknown>;
  setAngleSnapping?(on: boolean): Promise<unknown>;
  setRippleControl?(on: boolean): Promise<unknown>;
  setPerformanceMode?(on: boolean): Promise<unknown>;
  setLongRangeMode?(on: boolean): Promise<unknown>;
  setTurboMode?(on: boolean): Promise<unknown>;
  setButton?(button: string, action: string): Promise<unknown>;
  setDongleLight?(light: LightingState): Promise<unknown>;
  setLighting?(light: LightingState): Promise<unknown>;
  setZone?(light: ZoneLight): Promise<unknown>;
  setDongleLamps?(modes: number[]): Promise<unknown>;
  setDongleScreen?(screen: DongleScreen): Promise<unknown>;
  readDongleImages?(on?: (done: number) => void): Promise<DongleImage[]>;
  writeDongleImages?(images: DongleImage[], on?: (done: number) => void): Promise<unknown>;
  clearDongleImages?(): Promise<unknown>;
  saveMacro?(slot: number, macro: Macro): Promise<unknown>;
}

export interface RapidTrigger { enabled: boolean; press: number; release: number }
export interface KeySetting { travel: number; rt: RapidTrigger; color?: string }
export type SocdMode = "last" | "neutral" | "first";
export interface SocdPair { a: string; b: string; mode: SocdMode }
export interface KeyboardState {
  name: string; firmware: string[]; connection: "Wired" | "Wireless" | null; online: boolean | null;
  batteryPercent?: number | null; charging?: boolean | null;
  /** Satır satır tuş kodları (HID usage); 0 = o konumda tuş yok. */
  matrix: number[][] | null;
  travelLimits: { min: number; max: number; step: number };
  rtLimits: { min: number; max: number; step: number };
  /** full: aç/kapa ve ayrı basım-bırakma; single: tek mesafe; none: bu klavyede rapid trigger ayarı yok. */
  rtMode?: "full" | "single" | "none";
  pollingRateHz?: number | null; pollingRates?: number[];
  sleepSeconds?: number | null; sleepOptions?: readonly number[];
  deadZone?: { top: number; bottom: number } | null;
  gameMode?: boolean | null;
  light?: (LightingState & { direction?: string; directions?: readonly string[] }) | null;
  socd?: SocdPair[];
}
export interface KeyboardClient {
  open?(): Promise<void>;
  close(): Promise<void>;
  readStatus(): Promise<KeyboardState>;
  setPollingRate?(hz: number): Promise<unknown>;
  setSleep?(seconds: number): Promise<unknown>;
  setDeadZone?(zone: { top: number; bottom: number }): Promise<unknown>;
  setGameMode?(on: boolean): Promise<unknown>;
  setLight?(light: NonNullable<KeyboardState["light"]>): Promise<unknown>;
  /** Renk seçilirken klavyede anında gösterir; kalıcı kaydetmez. */
  previewLight?(light: LightingState): Promise<unknown>;
  /** Yalnızca ışığı okur; bütün durumu okumaktan çok daha kısa sürer. */
  readLight?(): Promise<KeyboardState["light"]>;
  readKey?(row: number, col: number): Promise<KeySetting>;
  /** Bütün tuşları tek seferde okuyup yazan klavyeler. */
  readKeys?(): Promise<Record<string, KeySetting>>;
  writeKeys?(list: { id: string; travel?: number; rt?: RapidTrigger }[]): Promise<unknown>;
  setKeyTravel?(row: number, col: number, mm: number): Promise<unknown>;
  setKeyRapidTrigger?(row: number, col: number, rt: RapidTrigger): Promise<unknown>;
  setKeyColor?(row: number, col: number, color: string): Promise<unknown>;
  setSocd?(pairs: SocdPair[]): Promise<unknown>;
}

export interface MacroEvent { type: "down" | "up"; key: string; delayMs: number }
export interface Macro { id: string; name: string; events: MacroEvent[] }
