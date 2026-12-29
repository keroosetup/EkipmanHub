// Sahte mağaza kayıtları: internete çıkmadan gerçek ürün adları ve elde duran fotoğraflarla çalışılır.
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const SHOPS = require("../src/shared/data/shops.json");

const PHOTOS = process.env.FOTO ?? "/home/claude/bg/in";
const MODEL = process.env.MODEL ?? "/home/claude/ekipmanhub/docs/model/isnet-1.onnx.gz";
const url = (n) => `https://cdn.shopify.com/deneme/${n}.jpg`;
const photos = () => (fs.existsSync(PHOTOS) ? fs.readdirSync(PHOTOS).filter((f) => f.endsWith(".jpg")) : []);
const LIST = [
  ["Wraith W65 Klavye (Manyetik Switch / HE)", "Wraith Esports", "Keyboard", ["Phantom White", "Cyber Blue", "Stealth Black"]],
  ["Wraith W60 Klavye", "Wraith Esports", "Keyboard"],
  ["Wraith W1 Wireless Mouse", "Wraith Esports", "Mouse", ["Beyaz", "Siyah"]],
  ["ATK RS7 Air Kablosuz Klavye", "ATK", "Keyboard"],
  ["ATK Blazing Sky F1 Wireless Mouse", "ATK", "Mouse"],
  ["VXE Dragonfly R1 Pro Max Wireless Mouse", "VXE", "Mouse", ["Beyaz", "Siyah", "Pembe"]],
  ["VGN Dragonfly F1 Pro Max Mouse", "VGN", "Mouse"],
  ["WLMouse Beast X Wireless Mouse", "WLmouse", "Mouse", ["Siyah", "Mor"]],
  ["WLMouse Beast G Max Wireless Mouse", "WLmouse", "Mouse"],
  ["MADLIONS MAD68 HE Klavye", "FGG", "Keyboard"],
  ["MADLIONS MAD68 HE V2 Klavye", "FGG", "Keyboard"],
  ["Logitech G Pro X Superlight 2 Wireless Mouse", "Logitech G", "Mouse"],
  ["Logitech G Pro X TKL Klavye", "Logitech G", "Keyboard"],
  ["Razer Viper V3 Pro Wireless Mouse", "Razer", "Mouse"],
  ["Attack Shark X11 Mouse", "Attack Shark", "Mouse"],
  ["Attack Shark X82 HE Klavye", "Attack Shark", "Keyboard"],
  ["AJAZZ AK820 Pro Klavye", "AJAZZ", "Keyboard"],
  ["HyperX Cloud II Headset", "HyperX", "Headset", ["Kırmızı", "Siyah"]],
  ["HyperX QuadCast 2 Microphone", "HyperX", "Microphone"],
  ["Moondrop Chu II IEM Kulaklık", "Moondrop", "In-Ear Monitors"],
  ["FIFINE AM8 Microphone", "FIFINE", "Microphone"],
  ["Rampage ZENITH PRO - 4000 Hz Kablosuz Oyuncu Mouse", "Rampage", "Mouse"],
];
/** Uygulamanın "urunler" klasörünü doldurur. */
function seed(data) {
  const dir = path.join(data, "urunler");
  const files = photos();
  fs.mkdirSync(path.join(dir, "gorseller"), { recursive: true });
  let n = 0;
  const image = () => {
    const at = url(n);
    const file = files[n++ % Math.max(1, files.length)];
    for (const width of [360, 1400]) {
      const u = new URL(at);
      u.searchParams.set("width", String(width));
      const name = createHash("sha256").update(u.href).digest("hex").slice(0, 32);
      if (file) fs.copyFileSync(path.join(PHOTOS, file), path.join(dir, "gorseller", name));
    }
    return at;
  };
  const list = LIST.map(([title, vendor, type, colors], i) => {
    const shades = colors?.map((name) => ({ name, image: image() }));
    return { title, vendor, type, handle: `deneme-${i}`, image: shades?.[0].image ?? image(), ...(shades ? { colors: shades } : {}) };
  });
  const at = Date.now();
  const write = (name, items) => fs.writeFileSync(path.join(dir, name), JSON.stringify({ at, list: items }));
  write(SHOPS.main.file, list);
  for (const s of SHOPS.extra) write(s.file, []);
  for (const s of SHOPS.makers) write(`1-${s.file}`, []);
  if (fs.existsSync(MODEL)) {
    fs.mkdirSync(path.join(dir, "model"), { recursive: true });
    fs.copyFileSync(MODEL, path.join(dir, "model", "isnet-1.onnx.gz"));
  }
}
const mainHost = new URL(SHOPS.main.url).hostname;
const brandOf = (host) => [...SHOPS.makers, ...SHOPS.extra].find((s) => new URL(s.url).hostname === host)?.brand ?? "Lamzu";
/** Mağazanın products.json cevabı: ana mağaza yukarıdaki listeyi, ötekiler birer ürün verir. */
function raw(host) {
  let n = 0;
  const product = ([title, vendor, type, colors], i) => {
    const shades = (colors ?? [null]).map((name, k) => ({ name, id: i * 10 + k + 1, src: url(n++) }));
    return {
      title, vendor, product_type: type, handle: `deneme-${i}`,
      images: shades.map(({ id, src }) => ({ id, src, variant_ids: [id] })),
      options: colors ? [{ name: "Renk" }] : [{ name: "Title" }],
      variants: shades.map(({ name, id }) => ({ id, option1: name ?? "Default Title", image_id: id })),
    };
  };
  return host === mainHost ? LIST.map(product) : [product([`${brandOf(host)} Deneme X9 Wireless Mouse`, brandOf(host), "Mouse"], 0)];
}
/** Görsel adresinin elde duran fotoğrafı. */
function photo(address) {
  const files = photos();
  return path.join(PHOTOS, files[Number(/(\d+)\.jpg/.exec(address)?.[1] ?? 0) % files.length]);
}
module.exports = { seed, raw, photo, MODEL };
