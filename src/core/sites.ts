import type { Category } from "./types";

/** Üreticinin kendi web ayar sayfası. Uygulama yalnızca bu listedeki adresleri kendi içinde açar. */
export interface Site { key: string; name: string; url: string; /** Uygulamanın kendi sürücüsü yok: sayfa doğrudan bununla açılır. */ first?: boolean; /** Ayar sayfası değil, üreticinin indirme sayfası; tarayıcıda açılır. */ download?: boolean; /** Sayfa geniş ekran istiyorsa küçültülerek gösterilir. */ zoom?: number }
const S = (key: string, name: string, url: string, first?: boolean): Site => ({ key, name, url, ...(first ? { first } : {}) });
type Row = [brand: string, category: Category, site: Site, only?: RegExp];
/** Tarayıcıdan ayar yapılamayan modeller: yalnızca üreticinin indirme sayfası vardır. */
const D = (key: string, name: string, url: string): Site => ({ key, name, url, download: true });
const both = (brand: string, site: Site): Row[] => [[brand, "keyboard", site], [brand, "mouse", site]];
/** only: bu sayfa yalnızca adı uyan modeller içindir; aynı markada üstte olan kazanır. */
const TABLE: Row[] = [
  ["wraith", "keyboard", S("wraith-klavye", "Wraith", "https://wraith.software/", true)],
  ["wraith", "mouse", S("wraith-mouse", "Wraith W1", "https://www.w1.software/", true)],
  ["fgg-madlions", "keyboard", S("fgg", "FGG HUB", "https://v2-hub.fgg.com.cn/#/hub", true)],
  ["wooting", "keyboard", S("wooting", "Wootility", "https://wootility.io/")],
  ["keychron", "keyboard", S("keychron", "Keychron Launcher", "https://launcher.keychron.com/")],
  ["arbiter-studio", "keyboard", S("arbiter", "Arbiter", "https://app.arbiterstudio.com/")],
  ["melgeek", "keyboard", S("melgeek", "MelGeek Hive", "https://hive.melgeek.com/")],
  ["drunkdeer", "keyboard", S("drunkdeer", "DrunkDeer Antler", "https://beta.drunkdeer-antler.com/")],
  ["angry-miao", "keyboard", S("am-klavye", "AM Master", "https://ammaster.angrymiao.com/rt")],
  ["angry-miao", "mouse", S("am-mouse", "AM Master", "https://ammaster.angrymiao.com/mouse")],
  ["wlmouse", "mouse", S("wlmouse", "WLMOUSE HUB", "https://gm.wlmouse.gg/")],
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
  ["aula", "keyboard", S("aula-hero", "AULA HERO", "https://hero.aulastar.com/"), /hero ?(68|84) ?he/i], ...both("aula", S("aula", "AULA HUB", "https://hub.aulacn.com/")),
  ["akko", "keyboard", S("akko-tac", "Akko TAC75", "https://demo.hubx.pro/keyboard/"), /tac ?75/i], ["akko", "keyboard", S("akko-klavye", "Akko", "https://web.akkogear.com/")], ["akko", "mouse", S("akko-mouse", "Akko Mouse", "https://driver.akkogear.com/")],
  ["monsgeek", "keyboard", S("monsgeek-eski", "MonsGeek", "https://monsgeek.rongyuan.tech/"), /mg ?(108|75)/i], ["monsgeek", "keyboard", S("monsgeek", "MonsGeek", "https://app.monsgeek.com/")],
  ["g-wolves", "mouse", S("gwolves", "G-Wolves", "https://www.mouse.xyz/")],
  ["royal-kludge", "keyboard", S("rk", "RK HUB", "https://drive.rkgaming.com/")], ["nuphy", "keyboard", S("nuphy", "NuPhy IO", "https://www.nuphy.io/en-US")],
  ["attack-shark", "keyboard", S("shark-klavye", "Attack Shark", "https://www.qmk.top/")], ["attack-shark", "mouse", S("shark-eski", "Attack Shark", "https://www.qmk.top/"), /\b(X3 ?PRO|R2|R3|X1)\b/i], ["attack-shark", "mouse", S("shark-mouse", "Attack Shark HUB", "https://controlhub.top/AttackShark/")],
  ["dareu", "mouse", S("dareu-yeni", "Dareu UniHub", "https://webhub.dareu.com/"), /ultra ?09|A950 ?G|\bAE ?[56]\b/i], ["dareu", "keyboard", S("dareu-yeni", "Dareu UniHub", "https://webhub.dareu.com/"), /flex ?(87|98)|cool ?98|A98 ?pro|blade/i], ...both("dareu", S("dareu", "Dareu", "https://driver.dareu.com/")),
  ...both("ajazz", S("ajazz", "AJAZZ", "https://ajazz.driveall.cn/#/")),
  ["yunzii", "mouse", S("yunzii-mouse", "YUNZII", "https://controlhub.top/YUNZII/")], ["yunzii", "keyboard", S("yunzii-al21", "YUNZII", "https://qmk.top/"), /AL ?21/i], ["yunzii", "keyboard", S("yunzii-c75", "YUNZII", "https://yunzii.hubx.pro/"), /C ?75/i], ["yunzii", "keyboard", S("yunzii", "YUNZII", "https://yunzii.driveall.cn/")],
  // Kaynak: furycube.com/pages/drivers altındaki model sayfaları (26.12.2026)
  ["furycube", "keyboard", S("fury-xs", "FURYCUBE M68HE (XS)", "https://furycube.xsyd.top/", true), /M68.*\bXS\b/i],
  ["furycube", "keyboard", { ...S("fury-he", "FURYCUBE HE V2", "https://www.he.furycube.com/", true), zoom: 0.7 }, /M68.*V ?2\b|M35|AE30|AE75 ?HE/i],
  ["furycube", "keyboard", S("fury-he-eski", "FURYCUBE M30HE ve M68HE", "https://driver.furycube.com/", true), /M30|M68/i],
  ["furycube", "mouse", { ...S("fury-mouse", "FURYCUBE Mouse", "https://inputdrv.com/Furycube", true), zoom: 0.7 }, /\b(G7|G9|G11|G13 ?S)\b/i],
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
  ["xvx", "keyboard", D("xvx-indir", "XVX", "https://www.xvxchannel.com/pages/softwares")],
  ...(["feker", "cidoo", "leobog", "sikakeyb", "royalaxe", "machenike"] as const).map((b): Row => [b, "keyboard", D("epomaker-indir", "EPOMAKER sürücü listesi", "https://epomaker.com/blogs/software")]),
  ["fl-esports", "keyboard", D("whatgeek-indir", "WhatGeek sürücü listesi", "https://www.whatgeek.com/pages/software-downloads")],
  ...both("redragon", D("redragon-indir", "Redragon", "https://redragonshop.com/pages/software")), ...both("trust", D("trust-indir", "Trust", "https://support.trust.com/tr/support/home")),
  ...both("msi", D("msi-indir", "MSI Center", "https://www.msi.com/Landing/MSI-Center")), ["hhkb", "keyboard", D("hhkb-indir", "HHKB Keymap Tool", "https://happyhackingkb.com/download/")],
  ["das-keyboard", "keyboard", D("das-indir", "Das Keyboard Q", "https://www.daskeyboard.io/get-started/software/")], ["realforce", "keyboard", D("realforce-indir", "REALFORCE", "https://www.realforce.co.jp/en/support/download/index.html")],
  ...both("corsair", S("corsair", "Corsair Web Hub", "https://www.corsair.com/web-hub/index.html")),
];
export const VIA_SITE = S("via", "VIA", "https://usevia.app/");
export const SITES: readonly Site[] = [...new Map([...TABLE.map((t) => t[2]), VIA_SITE].map((s) => [s.key, s])).values()];
export const siteFor = (brandId: string | null, category: Category, model = ""): Site | null => TABLE.find((t) => t[0] === brandId && t[1] === category && (!t[3] || t[3].test(model)))?.[2] ?? null;
export const sitesOf = (brandId: string): Site[] => [...new Map(TABLE.filter((t) => t[0] === brandId).map((t) => [t[2].key, t[2]])).values()];
/** Sayfa kendi alan adının içinde gezebilir (örneğin legacy.w1.software), dışarı çıkamaz. */
export function onSite(site: Site, url: string): boolean {
  try { const u = new URL(url), root = new URL(site.url).hostname.replace(/^www\./, ""); return u.protocol === "https:" && (u.hostname === root || u.hostname.endsWith(`.${root}`)); } catch { return false; }
}
