# EkipmanHub

Klavye, mouse, kulaklık ve mikrofonu tek yerden ayarlayan Windows uygulaması. İndirme: https://keroosetup.github.io/EkipmanHub/

Windows masaüstü programı (Electron + React + TypeScript). Tauri yerine Electron: derleme ortamında Rust'ın Windows hedefi indirilemedi, Electron ise HID erişimini kendisi sağlıyor.

- `electron/`      pencere, cihaz listeleme, dosya kaydetme
- `src/core/`      cihaz tanıma, durum makinesi, ayar tanımları, profil, marka kataloğu
- `src/adapters/`  marka sürücüleri (`DriverModule`); `openmouse.ts` OpenMouse paketlerini bağlar
- `src/ui/`        ekranlar
- `tests/`         `npm test`
- `scripts/`       kimlik tabloları ve sürüm yayınlama
- `build/`         simge, mini kurulum ve Microsoft Store paketi (`build/store`)
- `docs/`          indirme sitesi, gizlilik sayfası ve güncellemeler
- `arsiv/`         logo, video, sorun paneli, defter ve deneme betikleri

Derleme: `npm install`, `npm run dist` (çıktı `release/`).

## Lisans
AGPL-3.0-or-later (bkz. `LICENSE`). `vendor/` içindeki paketler OpenMouse projesinden, değiştirilmeden derlendi:
- https://github.com/OpenMouse-Project/mouse-protocol  a83006e23eaefc21c0abdbcbaaff031ecf49bd90
- https://github.com/OpenMouse-Project/keyboard-protocol  93160d97c15a0169440eac005f116e72a60f5742

Ürün fotoğrafları programla dağıtılmaz; çalışırken markaların kendi mağaza sayfalarından alınır ve telif hakları sahiplerine aittir.

Ek kaynaklar: Rampage SMX-R47 ferdioz61/smx-r47-studio ve Rampage Blink Livicianaa/rampage-blink-driver (ikisi de MIT, metinleri THIRD_PARTY.md dosyasında), VIA klavye kimlikleri the-via/keyboards (GPL-3.0), WLMouse ışık paketleri Creationsss/wl-mouse (AGPL-3.0), ATK ışık modları SunnybeeXD/OpenATK (MIT, © 2026 Sunnybee), kulaklık kimlikleri Sapd/HeadsetControl (GPL-3.0). EQ, kullanıcının kendi kurduğu Equalizer APO üzerinden çalışır.

## Mini kurulum
`npm run dist` ardından `python3 build/kucuk/hazirla.py <electron zip'inin açıldığı klasör>` ve
`npx electron-builder --win nsis --x64 --publish never --config build/kucuk/ayar.json --prepackaged release/kucuk`.
Electron kurulum sırasında resmî GitHub sayfasından iner ve SHA-256 ile denetlenir. Açma işini 7-Zip'in `7za.exe` aracı yapar (GNU LGPL, https://www.7-zip.org).

## Yeni sürüm yayınlama
1. `package.json` içindeki sürümü artır, `npm run dist` çalıştır, ardından yukarıdaki mini kurulum adımlarını yap.
2. `node scripts/surum.mjs <imza anahtarı> docs/guncelleme "Neler değişti"` (sitedeki sürüm yazısını ve Yenilikler bölümünü de yeniler; yeni marka eklendiyse `docs/index.html` içindeki marka listesine de yazılır)
3. `docs/` klasörünü `main` dalına gönder. Kurulu uygulamalar yeni sürümü en geç 6 saat içinde veya bir sonraki açılışta görür.

İmza anahtarı bu depoda yoktur ve hiçbir zaman konmamalıdır.
