"""Kucuk kurulum: once `npm run dist` calistirilir, sonra bu betik.
Kullanim: python3 build/kucuk/hazirla.py <resmi electron zip'inin acildigi klasor>
Resmi Electron dosyalariyla ayni olanlar paketten cikar; EkipmanHub.exe'nin farki bas.bin ve son.bin'e yazilir."""
import filecmp, hashlib, pathlib, shutil, sys, json
root = pathlib.Path(__file__).resolve().parents[2]; src = pathlib.Path(sys.argv[1]); full = root/'release/win-unpacked'; slim = root/'release/kucuk'; here = root/'build/kucuk'
if slim.exists(): shutil.rmtree(slim)
for f in full.rglob('*'):
    if not f.is_file() or f.name == 'EkipmanHub.exe': continue
    r = f.relative_to(full); s = src/('LICENSE' if r.name == 'LICENSE.electron.txt' else r)
    if r.name != 'LICENSE.electron.txt' and s.is_file() and filecmp.cmp(s, f, False): continue
    (slim/r).parent.mkdir(parents=True, exist_ok=True); shutil.copy2(f, slim/r)
a = (src/'electron.exe').read_bytes(); b = (full/'EkipmanHub.exe').read_bytes(); B = 1 << 16
assert len(b) >= len(a)
diff = [i for i in range(0, len(b), B) if a[i:i+B] != b[i:i+B]]
assert diff[0] == 0 and diff[1:] == list(range(diff[1], len(b), B)), 'fark beklenen yerde degil'
(here/'bas.bin').write_bytes(b[:4096]); assert a[4096:B] == b[4096:B]
(here/'son.bin').write_bytes(b[diff[1]:])
v = json.loads((root/'node_modules/electron/package.json').read_text())['version']; z = f'electron-v{v}-win32-x64.zip'
sha = hashlib.sha256((src.parent/z).read_bytes()).hexdigest()
(here/'surum.nsh').write_text(f'!define RT_URL "https://github.com/electron/electron/releases/download/v{v}/{z}"\n!define RT_SHA "{sha}"\n!define TAIL_AT {diff[1]}\n!define TAIL_LEN {len(b)-diff[1]}\n!define EXE_SHA "{hashlib.sha256(b).hexdigest()}"\n!define FULL_KB {sum(f.stat().st_size for f in full.rglob('*') if f.is_file())//1024}\n')
c = json.loads((root/'package.json').read_text())['build']; c['nsis'].update(include='build/kucuk/kucuk.nsh', artifactName='EkipmanHub Mini Kurulum.exe'); c['directories'] = {'output': 'release/kucuk-cikti'}
(here/'ayar.json').write_text(json.dumps(c, ensure_ascii=False, indent=1))
print((here/'surum.nsh').read_text())
