/** Öndeki programa göre ses modunu seçer. Oyunun içine bakılmaz; yalnızca Windows'un öndeki pencerenin program adı kullanılır. */
export type AutoMode = "off" | "game" | "film" | "music";
export interface Rule { app: string; name: string; mode: AutoMode }
export interface AutoSettings { on: boolean; rules: Rule[] }
export const appKey = (s: string) => s.trim().toLowerCase().replace(/\.exe$/, "");

/** Kendiliğinden tanınanlar: program adı (küçük harf, .exe yok) → ekranda görünen ad. */
export const KNOWN: Record<Exclude<AutoMode, "off">, Record<string, string>> = {
  game: {
    "valorant-win64-shipping": "VALORANT", cs2: "Counter-Strike 2", robloxplayerbeta: "Roblox", "fortniteclient-win64-shipping": "Fortnite", "league of legends": "League of Legends",
    r5apex: "Apex Legends", r5apex_dx12: "Apex Legends", overwatch: "Overwatch 2", tslgame: "PUBG", rustclient: "Rust", rocketleague: "Rocket League", gta5: "GTA V", gta5_enhanced: "GTA V", fivem: "FiveM", rdr2: "Red Dead Redemption 2",
    dota2: "Dota 2", cod: "Call of Duty", rainbowsix: "Rainbow Six Siege", rainbowsix_dx11: "Rainbow Six Siege", "deltaforceclient-win64-shipping": "Delta Force", "marvel-win64-shipping": "Marvel Rivals", escapefromtarkov: "Escape from Tarkov",
    "minecraft.windows": "Minecraft", eldenring: "Elden Ring", cyberpunk2077: "Cyberpunk 2077", witcher3: "The Witcher 3", "among us": "Among Us", eurotrucks2: "Euro Truck Simulator 2", fc25: "EA SPORTS FC 25", fc26: "EA SPORTS FC 26", genshinimpact: "Genshin Impact", "deadbydaylight-win64-shipping": "Dead by Daylight", bf6: "Battlefield 6", bf2042: "Battlefield 2042", "zula": "Zula", "wolfteam": "Wolfteam", "pointblank": "Point Blank",
  },
  film: { vlc: "VLC", "mpc-hc64": "MPC-HC", "mpc-hc": "MPC-HC", "mpc-be64": "MPC-BE", potplayermini64: "PotPlayer", potplayermini: "PotPlayer", kmplayer64: "KMPlayer", mpv: "mpv", stremio: "Stremio", plex: "Plex" },
  music: { spotify: "Spotify", applemusic: "Apple Music", itunes: "iTunes", deezer: "Deezer", tidal: "TIDAL", foobar2000: "foobar2000", aimp: "AIMP", musicbee: "MusicBee", winamp: "Winamp" },
};
export interface Match { app: string; name: string; mode: AutoMode }
/** Kullanıcının kuralı her zaman öndedir. */
export function matchApp(app: string, rules: readonly Rule[]): Match | null {
  const key = appKey(app), own = rules.find((r) => appKey(r.app) === key); if (own) return { app: key, name: own.name, mode: own.mode };
  for (const mode of ["game", "film", "music"] as const) { const name = Object.hasOwn(KNOWN[mode], key) ? KNOWN[mode][key] : undefined; if (name) return { app: key, name, mode }; }
  return null;
}
export const ENTER = 2000, LEAVE = 12000;
/** Kısa pencere geçişlerinde ses gidip gelmesin: mod programda 2 saniye durunca açılır, 12 saniye uzak kalınca bırakılır. */
export class AutoSwitch {
  now: Match | null = null; private next: Match | null = null; private since = 0;
  /** undefined: değişiklik yok. null: kullanıcının kendi moduna dön. */
  feed(app: string, time: number, rules: readonly Rule[]): Match | null | undefined {
    if (appKey(app) === "ekipmanhub" || appKey(app) === "electron") { this.since = time; return undefined; }
    const hit = matchApp(app, rules), same = (a: Match | null, b: Match | null) => a?.app === b?.app && a?.mode === b?.mode;
    if (!same(hit, this.next)) { this.next = hit; this.since = time; }
    if (same(hit, this.now) || time - this.since < (hit ? ENTER : LEAVE)) return undefined;
    this.now = hit; return hit;
  }
  reset() { this.now = this.next = null; this.since = 0; }
}
const KEY = "uph.auto";
const MODE_IDS = ["off", "game", "film", "music"];
export function loadAuto(): AutoSettings { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "") as AutoSettings; return { on: v.on === true, rules: Array.isArray(v.rules) ? v.rules.filter((r) => typeof r?.app === "string" && typeof r.name === "string" && MODE_IDS.includes(r.mode)) : [] }; } catch { return { on: false, rules: [] }; } }
export const saveAuto = (v: AutoSettings) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* depolama yok */ } };
