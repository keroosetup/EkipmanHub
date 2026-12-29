import subprocess
D='''<defs>
<linearGradient id="k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2d31"/><stop offset="1" stop-color="#131416"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0c0e"/><stop offset="1" stop-color="#000"/></linearGradient>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#cfd2d8"/></linearGradient></defs>'''
# taban: üstten bakılan tuş (gövde + çukur yüz)
CAP='<rect x="16" y="16" width="480" height="480" rx="112" fill="url(#s)"/><rect x="17.5" y="17.5" width="477" height="477" rx="110.5" fill="none" stroke="#3b3d43" stroke-width="3"/><rect x="52" y="38" width="408" height="402" rx="86" fill="url(#k)"/><rect x="53.5" y="39.5" width="405" height="399" rx="84.5" fill="none" stroke="#fff" stroke-opacity=".09" stroke-width="3"/>'
A=CAP+'''<g fill="none" stroke="url(#w)" stroke-width="30" stroke-linecap="round"><path d="M137 262V228A119 119 0 0 1 375 228V262" stroke="#f3f4f6"/></g>
<rect x="112" y="238" width="50" height="104" rx="25" fill="url(#w)"/><rect x="350" y="238" width="50" height="104" rx="25" fill="url(#w)"/>
<rect x="196" y="190" width="120" height="196" rx="60" fill="url(#w)"/><rect x="246" y="218" width="20" height="54" rx="10" fill="#17181b"/>'''
B=CAP+'''<g fill="#f3f4f6"><rect x="146" y="124" width="44" height="230" rx="22"/><rect x="146" y="124" width="150" height="44" rx="22"/><rect x="146" y="217" width="150" height="44" rx="22"/><rect x="146" y="310" width="150" height="44" rx="22"/></g>
<g fill="none" stroke="#f3f4f6" stroke-width="20"><circle cx="340" cy="146" r="27"/><circle cx="340" cy="332" r="27"/></g><circle cx="340" cy="239" r="37" fill="#f3f4f6"/>'''
# C: E harfi üç tuş
def key(x,y,w): return f'<rect x="{x}" y="{y+13}" width="{w}" height="76" rx="22" fill="#8d9098"/><rect x="{x}" y="{y}" width="{w}" height="76" rx="22" fill="url(#w)"/>'
C='<rect x="16" y="16" width="480" height="480" rx="112" fill="url(#k)"/><rect x="17.5" y="17.5" width="477" height="477" rx="110.5" fill="none" stroke="#3b3d43" stroke-width="3"/>'+key(126,104,260)+key(126,212,176)+key(126,320,260)
def svg(b): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{D}{b}</svg>'
for n,b in dict(a=A,b=B,c=C).items(): open(f'{n}.svg','w').write(svg(b))
