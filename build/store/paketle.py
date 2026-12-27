"""Microsoft Store paketi. Once: npm run build && npx electron-builder --win dir --x64 --publish never
Kullanim: python3 build/store/paketle.py <makemsix yolu>   (github.com/microsoft/msix-packaging, --pack ile derlenir)
Imzayi Store atar; bu paket cift tiklayarak kurulmaz."""
import json, os, pathlib, shutil, subprocess, sys
from PIL import Image
root = pathlib.Path(__file__).resolve().parents[2]; out = root/'release/store'; tree = out/'icerik'
v = json.loads((root/'package.json').read_text())['version']
shutil.rmtree(out, ignore_errors=True); (tree/'assets').mkdir(parents=True)
shutil.copytree(root/'release/win-unpacked', tree/'app', copy_function=os.link)
# Uygulama içinden Store güncellemesi (apt install gcc-mingw-w64-x86-64)
subprocess.run(['x86_64-w64-mingw32-gcc', '-O2', '-s', '-Wall', '-mwindows', '-static', '-o', str(tree/'app/resources/magaza.exe'), str(root/'native/magaza.c')], check=True)
(tree/'AppxManifest.xml').write_text((root/'build/store/AppxManifest.xml').read_text(encoding='utf-8').replace('@SURUM@', v), encoding='utf-8')
icon = Image.open(root/'build/icon.png').convert('RGBA')
for name, w, h, s in (('StoreLogo', 50, 50, 50), ('Square44x44Logo', 44, 44, 44), ('Square150x150Logo', 150, 150, 100), ('Wide310x150Logo', 310, 150, 100)):
    im = Image.new('RGBA', (w, h)); im.alpha_composite(icon.resize((s, s), Image.LANCZOS), ((w-s)//2, (h-s)//2)); im.save(tree/f'assets/{name}.png')
file = out/f'EkipmanHub-{v}-Store.msix'
subprocess.run([sys.argv[1], 'pack', '-d', str(tree), '-p', str(file)], check=True)
print(file, file.stat().st_size)
