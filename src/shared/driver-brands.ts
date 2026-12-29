/** Ayarları üretici sayfasına gitmeden doğrudan bu uygulamadan değişen markalar. Sürücüler src/drivers altındadır. */
export const DRIVER_BRANDS = {
  rampage: ["rampage"],
  openmouse: [
    "angry-miao", "arbiter-studio", "atk", "darmoshark", "fantech", "fgg-madlions", "finalmouse", "g-wolves", "hitscan", "ipi", "lamzu", "mchose", "ninjutso", "orbitalworks", "pulsar",
    "pwnage", "rawm", "scyrox", "teevolution", "valkyrie", "velota", "vgn", "vxe", "wallhack", "wlmouse", "wuque-studio", "zaopin", "razer", "logitech-g", "steelseries", "corsair",
    "hyperx", "asus-rog", "endgame-gear", "keychron", "glorious", "turtle-beach-roccat", "redragon", "microsoft", "incott", "a4tech-bloody", "motospeed", "ajazz", "aula", "huawei",
    "rapoo", "cooler-master", "leobog", "dareu", "thermaltake", "xiaomi", "8bitdo", "delux", "edifier-hecate", "gravastar", "vancer", "crdrako", "lunafury", "unius", "aqirys", "hator",
    "noir-gear", "k-snake", "vortexseries", "utechsmart", "cosmic-byte", "redgear", "sades", "amkette", "ryunix", "fater", "zaunkoenig", "lingbao", "xinmeng", "kochi",
    // Klavyeleri VIA konuşan markalar; kimlikleri data/via.json'da.
    "drop", "durgod", "feker", "geonworks", "kbdcraft", "kbdfans", "meletrix", "owlab", "skyloong",
  ],
} as const satisfies Record<string, readonly string[]>;
const ALL: ReadonlySet<string> = new Set(Object.values(DRIVER_BRANDS).flat());
export const brandHasDriver = (id: string): boolean => ALL.has(id);
