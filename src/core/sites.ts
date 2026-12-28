import type { Category } from "./types";

/** Üreticinin kendi web ayar sayfası. Uygulama yalnızca bu listedeki adresleri kendi içinde açar. */
export interface Site { key: string; name: string; url: string; /** Uygulamanın kendi sürücüsü yok: sayfa doğrudan bununla açılır. */ first?: boolean; /** Ayar sayfası değil, üreticinin indirme sayfası; tarayıcıda açılır. */ download?: boolean; /** Sayfanın düzgün çalışmak için istediği en küçük alan; pencere darsa sayfa küçültülür. Yazmıyorsa WIDE geçerlidir. */ need?: readonly [width: number, height: number] }
const S = (key: string, name: string, url: string, first?: boolean): Site => ({ key, name, url, ...(first ? { first } : {}) });
type Row = [brand: string, category: Category, site: Site, only?: RegExp];
/** Tarayıcıdan ayar yapılamayan modeller: yalnızca üreticinin indirme sayfası vardır. */
const D = (key: string, name: string, url: string): Site => ({ key, name, url, download: true });
const both = (brand: string, site: Site): Row[] => [[brand, "keyboard", site], [brand, "mouse", site]];
export const VIA_SITE = S("via", "VIA", "https://usevia.app/");
/** only: bu sayfa yalnızca adı uyan modeller içindir; aynı markada üstte olan kazanır. */
const TABLE: Row[] = [
  ["wraith", "keyboard", S("wraith-klavye", "Wraith", "https://wraith.software/", true)],
  ["wraith", "mouse", S("wraith-mouse", "Wraith W1", "https://www.w1.software/", true)],
  // Aynı marka, iki ayrı sayfa: ilk sürüm hub.fgg, V2 v2-hub (kullanıcı bildirdi, 27.12.2026). Numarası tanınmayan yeni modeller V2 sayfasına gider.
  ["fgg-madlions", "keyboard", S("fgg-ilk", "FGG HUB (ilk sürüm)", "https://hub.fgg.com.cn/", true), /^MADLIONS (?!.*\bV2\b)/],
  ["fgg-madlions", "keyboard", S("fgg", "FGG HUB V2", "https://v2-hub.fgg.com.cn/#/hub", true)],
  ["wooting", "keyboard", { ...S("wooting", "Wootility", "https://wootility.io/"), need: [1440, 810] }],
  ["keychron", "keyboard", S("keychron", "Keychron Launcher", "https://launcher.keychron.com/")],
  ["arbiter-studio", "keyboard", S("arbiter", "Arbiter", "https://app.arbiterstudio.com/")],
  ["melgeek", "keyboard", S("melgeek", "MelGeek Hive", "https://hive.melgeek.com/")],
  ["drunkdeer", "keyboard", S("drunkdeer", "DrunkDeer Antler", "https://beta.drunkdeer-antler.com/")],
  ["angry-miao", "keyboard", S("am-klavye", "AM Master", "https://ammaster.angrymiao.com/rt")],
  ["angry-miao", "mouse", S("am-mouse", "AM Master", "https://ammaster.angrymiao.com/mouse")],
  ["wlmouse", "mouse", S("wlmouse", "WLMOUSE HUB", "https://gm.wlmouse.gg/")],
  // Kaynak: wlmouse.com Software menüsü (28.12.2026)
  ["wlmouse", "keyboard", S("wl-huan63", "WLMOUSE HUAN63", "https://chn.wlmouse.com/huan63/connect"), /huan ?63/i], ["wlmouse", "keyboard", S("wl-ying63", "WLMOUSE YING63", "https://kb.wlmouse.gg/connect/"), /ying ?63/i], ["wlmouse", "keyboard", S("wl-ying75", "WLMOUSE YING75", "https://kb75.wlmouse.gg/#/connect"), /ying ?75/i],
  ["lamzu", "mouse", S("lamzu", "LAMZU Aurora", "https://www.lamzu.net/")],
  ["pulsar", "mouse", S("pulsar", "Pulsar Bibimbap", "https://bbb.pulsar.gg/")],
  ["hitscan", "mouse", S("hitscan", "Hitscan Control", "https://beta.control.hitscan.com/")],
  ["vaxee", "mouse", S("vaxee", "VAXEE Control Center", "https://vcc.vaxee.cn/")],
  ...(["keyboard", "mouse"] as const).flatMap((c): [string, Category, Site][] => [["finalmouse", c, S("finalmouse", "Finalmouse XPanel", "https://xpanel.finalmouse.com/")], ["epomaker", c, S("epomaker", "EPOMAKER HUB", "https://hub.epomaker.com/")], ["rapoo", c, S("rapoo", "Rapoo AHUB", "https://hub.rapoo.com/")]]),
  ...(["atk", "vxe", "velota"] as const).flatMap((b): Row[] => both(b, S("atk", "ATK HUB", "https://hub.atk.pro/"))),
  // VGN'in kendi sayfası; A75 ayrı bir sayfa kullanıyor (kaynak: vgnlab.com/pages/vgn-hub).
  ["vgn", "keyboard", S("vgn-a75", "VGN A75", "https://vgn.rongyuan.tech/"), /\bA ?75\b/i],
  ...both("vgn", S("vgn", "VGN HUB", "https://hub.vgnlab.com/")), ["vgn", "audio", S("vgn", "VGN HUB", "https://hub.vgnlab.com/"), /siren/i],
  // Kaynak: xrades.com/pages/driverlar
  ["xrades", "keyboard", S("xrades-klavye", "Xrades", "https://www.illumipc.com/", true)],
  ["xrades", "mouse", S("xrades-v3", "Xrades V3", "https://www.szjxdz-tech.com/XRADES/V3gamingmouse", true), /\bV ?3\b/i],
  ["xrades", "mouse", D("xrades-indir", "Xrades", "https://www.xrades.com/pages/driverlar")],
  // Kaynak: driver.ulugames.com.tr (27.12.2026): Howl 75, Reload serisi; Smailwolf RS6, M9 Max, M8
  ...both("ulugames", S("ulugames", "Ulugames", "https://driver.ulugames.com.tr/", true)), ["smailwolf", "mouse", S("smailwolf", "Smailwolf", "https://driver.ulugames.com.tr/", true)],
  ["aula", "keyboard", S("aula-hero", "AULA HERO", "https://hero.aulastar.com/"), /hero ?(68|84) ?he/i], ...both("aula", { ...S("aula", "AULA HUB", "https://hub.aulacn.com/"), need: [1600, 950] }),
  ["akko", "keyboard", S("akko-tac", "Akko TAC75", "https://demo.hubx.pro/keyboard/"), /tac ?75/i], ["akko", "keyboard", S("akko-klavye", "Akko", "https://web.akkogear.com/")], ["akko", "mouse", S("akko-mouse", "Akko Mouse", "https://driver.akkogear.com/")],
  ["monsgeek", "keyboard", S("monsgeek-eski", "MonsGeek", "https://monsgeek.rongyuan.tech/"), /mg ?(108|75)/i], ["monsgeek", "keyboard", S("monsgeek", "MonsGeek", "https://app.monsgeek.com/")],
  ["g-wolves", "mouse", S("gwolves", "G-Wolves", "https://www.mouse.xyz/")],
  ["royal-kludge", "keyboard", S("rk", "RK HUB", "https://drive.rkgaming.com/")], ["nuphy", "keyboard", S("nuphy", "NuPhy IO", "https://www.nuphy.io/en-US")],
  ["attack-shark", "keyboard", S("shark-klavye", "Attack Shark", "https://www.qmk.top/")], ["attack-shark", "mouse", S("shark-eski", "Attack Shark", "https://www.qmk.top/"), /\b(X3 ?PRO|R2|R3|X1)\b/i], 
  // Kaynak: attackshark.cn/system.aspx?ClassID=18 (27.12.2026). Bu modellerin web sayfası da önce Windows programı kurduruyor; doğrudan resmi indirme sayfası verilir.
  ["attack-shark", "mouse", D("shark-indir", "Attack Shark", "https://attackshark.com/pages/driver-download"), /^attack shark mouse\s*$|\b(R1|X6|G3( ?PRO)?|V3( ?PRO)?|V6|X8 ?(SE|PLUS|PRO)|(X3|X11)( ?(SE|MAX))?)\b(?! ?(ultra|ultimate|pro|V ?2))/i],
  ["attack-shark", "mouse", S("shark-mouse", "Attack Shark HUB", "https://controlhub.top/AttackShark/")],
  ["dareu", "mouse", S("dareu-yeni", "Dareu UniHub", "https://webhub.dareu.com/"), /ultra ?09|A950 ?G|\bAE ?[56]\b/i], ["dareu", "keyboard", S("dareu-yeni", "Dareu UniHub", "https://webhub.dareu.com/"), /flex ?(87|98)|cool ?98|A98 ?pro|blade/i], ...both("dareu", S("dareu", "Dareu", "https://driver.dareu.com/")),
  ...both("ajazz", S("ajazz", "AJAZZ", "https://ajazz.driveall.cn/#/")),
  ["yunzii", "mouse", S("yunzii-mouse", "YUNZII", "https://controlhub.top/YUNZII/")], ["yunzii", "keyboard", S("yunzii-al21", "YUNZII", "https://qmk.top/"), /AL ?21/i], ["yunzii", "keyboard", S("yunzii-c75", "YUNZII", "https://yunzii.hubx.pro/"), /C ?75/i], ["yunzii", "keyboard", S("yunzii", "YUNZII", "https://yunzii.driveall.cn/")],
  // Kaynak: furycube.com/pages/drivers altındaki model sayfaları (26.12.2026)
  ["furycube", "keyboard", S("fury-xs", "FURYCUBE M68HE (XS)", "https://furycube.xsyd.top/", true), /M68.*\bXS\b/i],
  ["furycube", "keyboard", { ...S("fury-he", "FURYCUBE HE V2", "https://www.he.furycube.com/", true), need: [1740, 900] }, /M68.*V ?2\b|M35|AE30|AE75 ?HE/i],
  ["furycube", "keyboard", S("fury-he-eski", "FURYCUBE M30HE ve M68HE", "https://driver.furycube.com/", true), /M30|M68/i],
  ["furycube", "mouse", { ...S("fury-mouse", "FURYCUBE Mouse", "https://inputdrv.com/Furycube", true), need: [1740, 900] }, /\b(G7|G9|G11|G13 ?S)\b/i],
  ["furycube", "mouse", S("fury-hub", "FURYCUBE Control HUB", "https://controlhub.top/Furycube/", true), /\b(G11 ?X|G13 ?PRO|G16|R7(?! ?wired)|R9)\b/i],
  ...both("furycube", D("fury-indir", "FURYCUBE", "https://www.furycube.com/pages/drivers")),
  // Rampage'in web ayar sayfası yok; Windows programları kendi indirme sayfasında.
  ...both("rampage", D("rampage-indir", "Rampage", "https://www.rampage.com.tr/pages/download")), ["rampage", "audio", D("rampage-indir", "Rampage", "https://www.rampage.com.tr/pages/download")],
  // Kaynak: womierkeyboard.com/pages/softwares (26.12.2026)
  ["womier", "keyboard", S("womier-98", "Womier WK98 ve M98", "https://womier.driveall.cn/jx/#/"), /\b(WK|M) ?98\b/i], ["womier", "keyboard", S("womier-m68", "Womier M68 HE V2", "https://womier.driveall.cn/#/"), /M ?68 ?HE ?V ?2/i],
  ["womier", "keyboard", S("womier-l80", "Womier L80", "https://prod.driveall.cn/"), /\bL ?80\b/i], ["womier", "keyboard", S("womier-l98", "Womier L98", "https://womier_l98.driveall.cn/"), /\bL ?98\b/i], ["womier", "keyboard", S("womier-sk30", "Womier SK30", "https://customer.driveall.cn/"), /\bSK ?30\b/i],
  ["womier", "keyboard", S("womier-he", "Womier HE", "https://qmk.top/"), /\b(S?K75 ?TMR|WD75 ?HE|SK61 ?HE|M68 ?HE ?PRO)\b/i],
  ["womier", "mouse", S("womier-rm1", "Womier RM1", "https://driver.simontek.cn/?model=Womier"), /\bRM ?1\b/i], ["womier", "mouse", S("womier-g56", "Womier G56", "https://driver.simontek.cn/?model=G56"), /\bG ?56\b/i], ["womier", "mouse", S("womier-g57", "Womier G57", "https://d0e21.yjx2012.com/"), /\bG ?57\b/i], ["womier", "mouse", S("womier-g58", "Womier G58", "https://g58.yjx2012.com/"), /\bG ?58\b/i],
  ...both("womier", D("womier-indir", "Womier", "https://womierkeyboard.com/pages/softwares")),
  // Kaynak: iqunix.com menüsü; seri adına göre üç ayrı sayfa
  ["iqunix", "keyboard", S("iqunix-ev", "IQUNIX EV", "https://ev.iqunix.com/"), /\bEV ?\d/i], ["iqunix", "keyboard", S("iqunix-ez", "IQUNIX EZ", "https://ez.iqunix.com/"), /\bEZ ?\d/i], ["iqunix", "keyboard", S("iqunix-ec", "IQUNIX EC", "https://ec.iqunix.com/"), /\bEC ?\d/i],
  ["lofree", "keyboard", S("lofree", "Lofree Control HUB", "https://www.lofree.tech/home"), /flow ?lite/i], ...both("lofree", D("lofree-indir", "Lofree", "https://www.lofree.co/pages/download-center")),
  ["wobkey", "keyboard", D("wobkey-indir", "WOBKEY", "https://wobkey.com/pages/rainy_75_support")],
  // Kaynak: xvxchannel.com/pages/softwares (28.12.2026). VIA'lılar uygulamanın kendi ekranında ayarlanır; kalan eski modeller ve mouse'lar Windows programı ister.
  ["xvx", "keyboard", VIA_SITE, /\bM ?67\b|\bL ?75 ?Air\b|\bMU ?68\b|\bC ?67\b/i],
  ["xvx", "keyboard", S("xvx-m98", "XVX M98", "https://m98.xvxchannel.com/"), /\bM ?98\b/i], ["xvx", "keyboard", S("xvx-m61pro", "XVX M61 Pro", "https://m61pro.xvxchannel.com/"), /\bM ?61 ?Pro\b/i],
  ["xvx", "keyboard", S("xvx-he68", "XVX HE68", "https://he68.xvxchannel.com/"), /\bHE ?68\b/i], ["xvx", "keyboard", S("xvx-trooper", "XVX Trooper63 HE", "https://trooper63.xvxchannel.com/"), /trooper ?63/i],
  ...both("xvx", D("xvx-indir", "XVX", "https://www.xvxchannel.com/pages/softwares")),
  ...(["feker", "cidoo", "leobog", "sikakeyb", "royalaxe", "machenike"] as const).map((b): Row => [b, "keyboard", D("epomaker-indir", "EPOMAKER sürücü listesi", "https://epomaker.com/blogs/software")]),
  ["fl-esports", "keyboard", D("whatgeek-indir", "WhatGeek sürücü listesi", "https://www.whatgeek.com/pages/software-downloads")],
  ...both("redragon", D("redragon-indir", "Redragon", "https://redragonshop.com/pages/software")), ...both("trust", D("trust-indir", "Trust", "https://support.trust.com/tr/support/home")),
  ...both("msi", D("msi-indir", "MSI Center", "https://www.msi.com/Landing/MSI-Center")), ["hhkb", "keyboard", D("hhkb-indir", "HHKB Keymap Tool", "https://happyhackingkb.com/download/")],
  ["das-keyboard", "keyboard", D("das-indir", "Das Keyboard Q", "https://www.daskeyboard.io/get-started/software/")], ["realforce", "keyboard", D("realforce-indir", "REALFORCE", "https://www.realforce.co.jp/en/support/download/index.html")],
  // Kaynaklar üreticilerin kendi destek sayfaları (27.12.2026): duckyhub.io, varmilo.com/pages/manual, waizowl.com, keydous.store/pages/downloads
  ["ducky", "keyboard", S("ducky-one-x", "Ducky One X", "https://one-x.duckyhub.io/stroke"), /one ?x/i], ["ducky", "keyboard", S("ducky", "DuckyHub", "https://duckyhub.io/")],
  ["varmilo", "keyboard", S("varmilo-fk2", "Varmilo FK2", "https://fk2.varmilo.com/"), /\bFK ?2\b|kassai|\bHA ?10/i], ["varmilo", "keyboard", S("varmilo-ap", "Varmilo APT ve APV", "https://varmilo.kbhub.org/"), /\bAP[TV]/i], ["varmilo", "keyboard", S("varmilo", "Varmilo HE", "https://varmilohe.cn/"), /\bHE\b|muse ?65|sakura|sea melody/i], ["varmilo", "keyboard", D("varmilo-indir", "Varmilo", "https://varmilo.com/pages/manual")],
  ["waizowl", "mouse", S("waizowl-uwb", "Waizowl Cloud Ultra", "https://uwb.waizowl.com/"), /ultra|uwb/i], ["waizowl", "mouse", S("waizowl", "Waizowl Roost", "https://owlnest.waizowl.com/")],
  ["keydous", "keyboard", S("keydous-tmr", "Keydous TMR", "https://www.qmk.top/"), /NJ ?80.*V ?3|NJ ?98.*(V ?4|TMR)/i], ["keydous", "keyboard", S("keydous", "Keydous", "https://keydousnj.rongyuan.tech/")],
  // Kaynak: chilkey.com/pages/console
  ["chilkey", "keyboard", S("chilkey-sf", "Chilkey SF60", "https://driveshid.chilkey.cn/"), /\bSF ?\d/i], ["chilkey", "keyboard", S("chilkey-s75", "Chilkey Slice75 HE", "https://slice75he.chilkey.com/"), /slice ?75/i], ["chilkey", "keyboard", S("chilkey-s68", "Chilkey Slice68 HE", "https://drive.chilkey.com/#/connect"), /slice ?68/i],
  ["chilkey", "keyboard", S("chilkey-104", "Chilkey ND104", "https://nd104.chilkey.com/"), /ND ?104/i], ["chilkey", "keyboard", S("chilkey-75lp", "Chilkey ND75 LP", "https://nd75lp.chilkey.com/"), /ND ?75 ?LP/i], ["chilkey", "keyboard", S("chilkey-75", "Chilkey ND75", "https://nd75.chilkey.com/"), /ND ?75/i], ["chilkey", "keyboard", S("chilkey-tkl", "Chilkey ND TKL", "https://ndtkl.chilkey.com/"), /ND ?(TKL|87)/i], ["chilkey", "keyboard", S("chilkey-65cs", "Chilkey ND65 CS HE", "https://nd65cshe.chilkey.com/"), /ND ?65 ?CS/i],
  ["chilkey", "mouse", S("chilkey-mouse", "Chilkey Glacier", "https://glacierlw.chilkey.com/")], ["chilkey", "keyboard", D("chilkey-indir", "Chilkey", "https://chilkey.com/pages/console")],
  // Kaynak: weikav.com/waikv-software
  ["weikav", "keyboard", S("weikav-l65", "Weikav Lucky65 V3", "https://lucky65v3.hsgaming.cn/"), /lucky ?65 ?v ?3/i], ["weikav", "keyboard", S("weikav-n108", "Weikav NUT108", "https://weikavnut108.hsgaming.cn/"), /nut ?108/i], ["weikav", "keyboard", S("weikav-n65cu", "Weikav NUT65 CU", "https://weikavnut65cu.hsgaming.cn/"), /nut ?65 ?cu/i], ["weikav", "keyboard", S("weikav-n65", "Weikav NUT65", "https://weikavnut65.hsgaming.cn/"), /nut ?65/i], ["weikav", "keyboard", S("weikav-m102", "Weikav MAX102", "https://weikavmax102.hsgaming.cn/"), /max ?102/i],
  ["weikav", "keyboard", S("weikav-eg75", "Weikav EG75", "https://hub.xsyd.top/"), /eg ?75/i], ["weikav", "keyboard", S("weikav-air", "Weikav AIR68", "https://www.illumipc.com/"), /air ?68/i], ["weikav", "keyboard", S("weikav-kone", "Weikav K-ONE", "https://k-one.mkbms.cn/"), /k-? ?one/i], ["weikav", "keyboard", S("weikav", "Weikav Hub", "https://weikav.driveall.cn/"), /nut ?(75|87|21)|vega ?108/i], ["weikav", "keyboard", D("weikav-indir", "Weikav", "https://weikav.com/waikv-software/")],
  ["gamakay", "keyboard", S("gamakay", "Gamakay GearHub", "https://gearhub.top/")],
  // Kaynak: havitsmart.com/pages/driver-download
  ["havit", "mouse", S("havit", "Havit Houyi", "https://houyi.bykc.com.cn/"), /houyi|\bM ?[45] ?pro/i], ...both("havit", D("havit-indir", "Havit", "https://havitsmart.com/pages/driver-download")),
  // Kaynak: onikuma.com/software-downloads
  ["onikuma", "keyboard", S("onikuma", "Onikuma klavye", "https://www.onikuma.rdmctmzt.com/"), /MT ?(707|603)/i], ["onikuma", "keyboard", S("onikuma-g", "Onikuma G67 ve G69", "https://onikua.driveall.cn/"), /\bG ?6[79]\b/i], ...["10", "09", "08", "07", "05", "03"].map((n): Row => ["onikuma", "mouse", S(`onikuma-dm${n}`, `Onikuma DM${n}`, `https://dm${n}.yjx2012.com/`), new RegExp(`DM ?${n}`, "i")]), ...both("onikuma", D("onikuma-indir", "Onikuma", "https://www.onikuma.com/software-downloads/")),
  // Yalnızca Windows programı olanlar
  ...both("cherry", D("cherry-indir", "CHERRY UTILITY", "https://www.cherry.de/en-gb/products/software-services/cherry-utility")), ...both("coolkiller", D("coolkiller-indir", "CoolKiller", "https://coolkiller.com/pages/driver")), ["luminkey", "keyboard", D("luminkey-indir", "LUMINKEY", "https://www.luminkey.com/pages/user-guide")],
  ...both("newmen", D("newmen-indir", "Newmen", "https://www.newmen.com.cn/download.php")), ...both("cougar", D("cougar-indir", "Cougar", "https://cougargaming.com/downloads/")), ...both("marvo", D("marvo-indir", "Marvo", "https://www.marvo-tech.com/collections/download")),
  ...both("corsair", S("corsair", "Corsair Web Hub", "https://www.corsair.com/web-hub/index.html")),
];
/** Birçok markanın aynı anda kullandığı ortak üretici sayfaları; sürücüsü olmayan cihazda kullanıcı sırayla dener. */
export const COMMON: Record<"mouse" | "keyboard", readonly Site[]> = {
  keyboard: [S("ortak-gearhub", "GearHub", "https://gearhub.top/"), S("ortak-illumi", "iLLumiPC", "https://www.illumipc.com/"), S("ortak-driveall", "DriveAll", "https://prod.driveall.cn/")],
  mouse: [S("ortak-gearhub", "GearHub", "https://gearhub.top/"), S("ortak-control", "Control HUB", "https://controlhub.top/AttackShark/"), { ...S("ortak-input", "InputDrv", "https://inputdrv.com/Furycube"), need: [1740, 900] }],
};
export const isCommon = (s: Site): boolean => s.key.startsWith("ortak-");
export const SITES: readonly Site[] = [...new Map([...TABLE.map((t) => t[2]), VIA_SITE, ...COMMON.keyboard, ...COMMON.mouse].map((s) => [s.key, s])).values()];
export const siteFor = (brandId: string | null, category: Category, model = ""): Site | null => TABLE.find((t) => t[0] === brandId && t[1] === category && (!t[3] || t[3].test(model)))?.[2] ?? null;
/** Madlions klavyesi sayfada çıkmazsa denenecek öbür sürümün sayfası. */
export const otherVersion = (s: Site): Site | null => (s.key === "fgg" || s.key === "fgg-ilk" ? SITES.find((x) => x.key === (s.key === "fgg" ? "fgg-ilk" : "fgg")) ?? null : null);
export const sitesFor = (brandId: string, category: Category): Site[] => TABLE.filter((t) => t[0] === brandId && t[1] === category).map((t) => t[2]);
export const sitesOf = (brandId: string): Site[] => [...new Map(TABLE.filter((t) => t[0] === brandId).map((t) => [t[2].key, t[2]])).values()];
/** Sayfa kendi alan adının içinde gezebilir (örneğin legacy.w1.software), dışarı çıkamaz. */
export function onSite(site: Site, url: string): boolean {
  try { const u = new URL(url), root = new URL(site.url).hostname.replace(/^www\./, ""); return u.protocol === "https:" && (u.hostname === root || u.hostname.endsWith(`.${root}`)); } catch { return false; }
}
/** Birçok ayar sayfası daha dar pencerede "pencere çok küçük" deyip çalışmıyor (denendi: 27.12.2026). */
const WIDE = [1280, 700] as const;
export const zoomFor = (site: Site, width: number, height: number): number => { const [w, h] = site.need ?? WIDE; return width > 0 && height > 0 ? Math.max(0.5, Math.min(1, width / w, height / h)) : 1; };
