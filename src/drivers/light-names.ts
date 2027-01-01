/** Sürücülerin İngilizce ışık adları için Türkçe karşılıklar; listede yoksa özgün adı gösterilir. */
const NAMES: Record<string, string> = {
  off: "Kapalı", static: "Sabit", "constant on": "Sabit", "always on": "Sabit", breathing: "Nefes alma", breath: "Nefes alma", rainbow: "Gökkuşağı", "rainbow wave": "Gökkuşağı dalgası",
  "rainbow wheel": "Gökkuşağı çarkı", rainbowcycle: "Gökkuşağı döngüsü", "spectrum cycle": "Renk döngüsü", spectrum: "Renk döngüsü", "spectral cycle": "Renk döngüsü", wave: "Dalga",
  "horiz wave": "Yatay dalga", "vert wave": "Dikey dalga", ripple: "Halka", ripples: "Halkalar", reactive: "Basınca yanan", trigger: "Basınca yanan", trail: "İz bırakan",
  starlight: "Yıldız ışığı", stars: "Yıldızlar", "star twinkle": "Yıldız parıltısı", snow: "Kar", raindrop: "Yağmur damlası", "digital rain": "Dijital yağmur", vortex: "Girdap",
  spiral: "Sarmal", laser: "Lazer", "laser rain": "Lazer yağmuru", snake: "Yılan", neon: "Neon", aurora: "Kutup ışığı", flow: "Akan ışık", flowing: "Akan ışık", "mixed flow": "Karışık akış",
  waterfall: "Şelale", windmill: "Yel değirmeni", fireworks: "Havai fişek", "key firework": "Basınca havai fişek", "key ripple": "Basınca halka", "key trail": "Basınca iz",
  "key beam": "Basınca ışın", "solid ripple": "Tek renk halka", custom: "Özel", disco: "Disko", rotate: "Dönen", rotating: "Dönen", "center spin": "Merkezde dönen",
  "center spread": "Merkezden yayılan", "diag flow": "Çapraz akış", "linear grad": "Renk geçişi", colourful: "Çok renkli", glittering: "Parıltı", falling: "Düşen", scrolling: "Kayan",
  explode: "Patlama", "lights off": "Kapalı", "static white": "Sabit beyaz", "reactive white": "Basınca yanan beyaz", "wave left": "Sola dalga", "wave right": "Sağa dalga",
  "single on": "Basınca yanan (tek tuş)", "single off": "Basınca sönen (tek tuş)", "custom (per-key)": "Özel (tuş tuş)", "pulsating": "Nabız", "rolling": "Yuvarlanan", "tilt": "Eğik", "launch": "Fırlayan", "outward": "Dışa yayılan", "bottom up": "Aşağıdan yukarı", "sine wave": "Sinüs dalgası", "circle wave": "Dairesel dalga", "meteor": "Meteor", "kaleidoscope": "Kaleydoskop", "shadow": "Gölge", "blossom": "Çiçek", "colorful fountain": "Renkli fıskiye", "magnetic": "Manyetik", "love": "Kalp", "rippling": "Dalgalanan", "traffic": "Trafik",
};
export interface Effect {
  id: string;
  label: string;
}
export function effectName(label: string): string {
  const plain = label.replaceAll("_", " ");
  return NAMES[plain.toLowerCase()] ?? plain;
}
/** Aynı ada düşen iki efekt karışmasın diye ikincisine numara eklenir. */
export function effectNames(list: readonly Effect[]): { id: string; name: string }[] {
  const seen = new Map<string, number>();
  return list.map((e) => {
    const name = effectName(e.label);
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return { id: e.id, name: n > 1 ? `${name} ${n}` : name };
  });
}
