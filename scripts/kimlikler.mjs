// Sürücü kitaplıklarındaki bütün USB kimliklerini toplar: node scripts/kimlikler.mjs → src/core/ids.json
import { readdirSync, statSync, writeFileSync } from "node:fs"; import path from "node:path";
globalThis.window ??= globalThis;
const roots=["protocol","keyboard-protocol"].map(p=>new URL(`../node_modules/@openmouse/${p}/dist`,import.meta.url).pathname);
const out=new Map();let KEY="",ROOT=""; const hex=n=>n.toString(16).padStart(4,"0");
const add=(v,p,n,src,extra={})=>{if(!Number.isInteger(v)||!Number.isInteger(p)||v>65535||p>65535)return;const k=hex(v)+":"+hex(p);const o=out.get(k)??{vid:v,pid:p,names:new Set,src:new Set,keys:new Set,roots:new Set,f:[]};if(n)o.names.add(n);o.src.add(src);o.keys.add(KEY);o.roots.add(ROOT);if(extra.usagePage!=null)o.f.push([extra.usagePage,extra.usage??null]);out.set(k,o)};
const walk=d=>readdirSync(d).flatMap(f=>{const p=path.join(d,f);return statSync(p).isDirectory()?walk(p):p.endsWith(".js")?[p]:[]});
for(const r of roots)for(const f of walk(r)){let m;try{m=await import(f)}catch{continue}
 const src=path.relative(r,f); const vids=Object.entries(m).filter(([k,v])=>/VENDOR_ID|_VID$/.test(k)&&typeof v==="number").map(e=>e[1]);
 const visit=(x,dep,key)=>{if(!x||dep>4)return;if(x instanceof Map){for(const[k,v]of x)visit(v&&typeof v==="object"?{productId:typeof k==="number"?k:undefined,...v}:typeof v==="string"&&typeof k==="number"?{productId:k,name:v}:v,dep+1);return}if(Array.isArray(x)||x instanceof Set){for(const v of x)visit(v,dep+1);return}if(typeof x!=="object")return;
  const pid=x.productId??x.pid,vid=x.vendorId??x.vid,name=x.name??x.model??x.displayName??x.label;
  if(Number.isInteger(pid)){const V=Number.isInteger(vid)?[vid]:vids.length===1?vids:[];for(const v of V)add(v,pid,typeof name==="string"?name:null,src,x)}
  for(const[k,v]of Object.entries(x))if(v&&typeof v==="object"){visit(Number.isInteger(+k)&&+k>0&&!Array.isArray(x)&&v.productId==null&&v.name?{productId:+k,...v}:v,dep+1)}};
 for(const[k,v]of Object.entries(m))if(typeof v==="object"){KEY=k;ROOT=r.includes("keyboard")?"k":"m";visit(v,0,k)}}
const l=[...out.values()].map(o=>({...o,names:[...o.names],src:[...o.src],keys:[...o.keys],roots:[...o.roots]}));writeFileSync("/tmp/cihazlar.json",JSON.stringify(l));

const MAP={orbital:"orbitalworks",gwolves:"g-wolves",endgame:"endgame-gear",hecate:"edifier-hecate",logitech:"logitech-g",asus:"asus-rog",roccat:"turtle-beach-roccat",bloody:"a4tech-bloody",a4tech:"a4tech-bloody",attackshark:"attack-shark",arbiter:"arbiter-studio",wuque:"wuque-studio",coolermaster:"cooler-master",angrymiao:"angry-miao",royalkludge:"royal-kludge","8bitdo":"8bitdo",lamzuatlantis:"lamzu"};
const OK=new Set("orbitalworks g-wolves endgame-gear edifier-hecate logitech-g asus-rog turtle-beach-roccat a4tech-bloody attack-shark arbiter-studio wuque-studio cooler-master angry-miao royal-kludge 8bitdo lamzu ajazz atk aula corsair dareu darmoshark delux fantech finalmouse glorious gravastar hitscan huawei hyperx incott keychron leobog mchose microsoft motospeed ninjutso pulsar pwnage rapoo rawm razer redragon scyrox steelseries teevolution thermaltake vaxee vgn wallhack wlmouse wooting xiaomi zaopin fgg-madlions".split(" "));
const brandOf=(x)=>{const c=[...x.src.filter(s=>!/^drivers\/(index|vendors|registry)|^index/.test(s)).map(s=>s.replace(/^drivers\//,"").split("/")[0]),...x.keys.map(k=>k.split("_")[0].toLowerCase())];const v=new Map;for(const r of c){const f=r.toLowerCase().replace(/[^a-z0-9]/g,""),b=MAP[f]??[...OK].find(o=>o.replace(/-/g,"")===f)??(f.startsWith("glorious")?"glorious":null);if(b)v.set(b,(v.get(b)??0)+1)}return v.size===1?[...v.keys()][0]:null};
const T={};for(const x of l){const b=brandOf(x),n=x.names.length===1&&/[a-z]{2}|\d/i.test(x.names[0])&&!/receiver|test|^mouse$/i.test(x.names[0])?x.names[0]:"",k=x.roots.length===1?x.roots[0]:"";if(b&&x.pid>=0x20)T[hex(x.vid)+":"+hex(x.pid)]=[b,k,...(n?[n]:[])]}

// ---- Marka denetimi ----
// Yukarıdaki marka dosyanın klasöründen gelir ve yanılabilir: "lamzu" klasöründe Attack Shark, CRDRAKO, Vancer; "atk" klasöründe VXE ve VGN de var.
// Burada kitaplığın o ürün için AÇIKÇA yazdığı marka esas alınır, yoksa o numarayı sahiplenen sürücünün markası.
const slug=(s)=>({logitech:"logitech-g",asus:"asus-rog",roccat:"turtle-beach-roccat",bloody:"a4tech-bloody",a4tech:"a4tech-bloody",hecate:"edifier-hecate",orbital:"orbitalworks","turtle beach":"turtle-beach-roccat"})[s.toLowerCase()]??s.toLowerCase().replace(/[^a-z0-9]+/g,"-");
const said=new Map,vidset=new Set,fns=[],filtered=new Set; const say=(k,b,n,kind)=>{const o=said.get(k)??{b:new Set,n:new Set,k:new Set};if(b)o.b.add(b);if(n)o.n.add(n);if(kind)o.k.add(kind);said.set(k,o)};
for(const r of roots)for(const f of walk(r)){let m;try{m=await import(f)}catch{continue}const kind=r.includes("keyboard")?"k":"m";
 // GearHub ve RY6601 tablolarındaki sayılar USB numarası değil, mouse'un kendi iç numarasıdır.
 const inner=/gearhub/.test(f);
 for(const[k,v]of Object.entries(m)){if(/VENDOR_IDS?$|_VID$/.test(k))for(const x of v&&typeof v==="object"?Object.values(v):[v])if(Number.isInteger(x))vidset.add(x);
  if(/FILTERS?$/.test(k)&&Array.isArray(v))for(const x of v)if(x?.vendorId){vidset.add(x.vendorId);if(x.productId!=null){filtered.add(hex(x.vendorId)+":"+hex(x.productId))}}
  if(typeof v==="function"&&/Product$|Model$/.test(k)&&k!=="arbiterProduct"&&/^[^(]*\(vendorId, productId/.test(String(v)))fns.push([v,kind]);
  if(!inner&&v instanceof Object&&!Array.isArray(v)===false)for(const x of v)if(x&&typeof x==="object"&&x.brand&&Number.isInteger(x.vendorId)&&Number.isInteger(x.productId))say(hex(x.vendorId)+":"+hex(x.productId),x.brand,x.model??x.name,kind);
  if(k==="BITMOUSE_PRODUCTS")for(const[p,x]of v)say("373b:"+hex(p),x.receiver&&(!x.cidMid||x.pairedMice)?null:x.brand??"ATK",x.receiver?null:x.name,kind)}}
for(const[fn,kind]of fns)for(const v of vidset)for(let p=0;p<65536;p++){let x;try{x=fn(v,p)}catch{break}if(x&&typeof x==="object")say(hex(v)+":"+hex(p),x.brand,x.model??x.name,kind)}
const rep=(id,len)=>({reportId:id,items:[{reportSize:8,reportCount:len}]}),lists=[];for(const[p,kind]of[["protocol","m"],["keyboard-protocol","k"]]){const m=await import(new URL(`../node_modules/@openmouse/${p}/dist/drivers/registry.js`,import.meta.url).pathname);for(const v of Object.values(m))if(Array.isArray(v)&&v[0]?.supports)lists.push([v,kind])}
const PAGES=[[0xff00,1],[0xff00,0],[0xff00,2],[0xffff,0],[0xffff,1],[0xffff,2],[0xff60,0x61],[0xff01,0],[0xff01,1],[0xff01,2],[0xff02,1],[0xff02,2],[0xff05,1],[0xffa0,1],[0xff03,1],[0xff04,1],[0xff06,1],[0xff07,1],[0xff0a,1],[0xffc0,1],[0xffc1,1],[0xffc2,4],[0xff13,1],[0xff55,0x202],[0xff43,0x202],[0xff31,0x74],[0xff1c,0x92],[0xff32,1],[0x8c,1],[1,2],[1,6],[1,0x80],[1,0],[12,1]];
const owners=(k)=>{const[v,p]=k.split(":").map((x)=>parseInt(x,16)),m=new Set,kb=new Set;for(const len of[64,63,20,19,16,17,15,31,32,33,65,7,8,9,90,519,520,1040]){const r=[0,1,2,3,4,5,6,7,8,9,12,16,17,32,0x51,0xa0,0xa1,0xb1,0xb5].map((i)=>rep(i,len)),cs=PAGES.map(([usagePage,usage])=>({usagePage,usage,inputReports:r,outputReports:r,featureReports:r,children:[]}));for(const c of[...cs.map((c)=>[c]),cs]){const d={vendorId:v,productId:p,productName:"",opened:false,collections:c,addEventListener(){},removeEventListener(){}};for(const[reg,t]of lists)for(const e of reg){try{if(e.supports(d)&&e.brand!=="VIA")(t==="m"?m:kb).add(e.brand)}catch{}}}}return{m:[...m],k:[...kb]}};
/** Üreticinin programı bunları "ATK" diye yazar ama kutusunda VXE ve VGN yazar (atk.store, rtings, techpowerup). */
const real=(b,n)=>/^(atk )?mad r\b/i.test(n)?["vxe","VXE "+n.replace(/^atk /i,"")]:/^((atk|vgn) )?(dragonfly )+f1/i.test(n)?["vgn",n.replace(/^((atk|vgn) )?(dragonfly )+/i,"VGN Dragonfly ")]:/^vxe\b/i.test(n)?["vxe",n]:/^velota\b/i.test(n)?["velota",n]:[b,n];
/** Kitaplığın yorumlarında veya sürücüsünde adı yazan ama tablosunda olmayanlar. */
const HAND={"3554:f520":["teevolution"],"3554:f522":["teevolution"],"3554:f5bb":["teevolution"],"3554:f58a":["vxe"],"3554:f58e":["vxe"],"3554:f58c":["vxe"],"3554:f58f":["vxe"],"3554:fb56":["vgn","VGN Dragonfly F2 Master+"],"3554:fb57":["vgn","VGN Dragonfly F2 Master+"],"3057:0005":["vaxee"],"1b80:b412":["redgear","Redgear X13"],"32c2:0066":["amkette"],"32c2:6621":["amkette"],"04f3:026d":["amkette"],"25a7:fa0b":["aqirys","AQIRYS Polaris"],"25a7:fa0c":["aqirys","AQIRYS Polaris"],"25a7:fa0f":["aqirys","AQIRYS Polaris"]};
/* WLMouse alıcıları kendini kısa tanıtır: "BEAST MAX", Beast X Max'tir; "BEAST MINI", Beast X Mini'dir. */
Object.assign(HAND,{"36a7:a856":["wlmouse","WLMouse Beast X V2"],"36a7:a857":["wlmouse","WLMouse Beast X V2"],"36a7:a860":["wlmouse","WLMouse Beast G"],"36a7:a861":["wlmouse","WLMouse Beast G"],"36a7:a863":["wlmouse","WLMouse Huan"],"36a7:a864":["wlmouse","WLMouse Huan"],"36a7:a866":["wlmouse","WLMouse Beast Miao"],"36a7:a867":["wlmouse","WLMouse Beast Miao"],"36a7:a868":["wlmouse","WLMouse Beast X Mini Pro"],"36a7:a869":["wlmouse","WLMouse Beast X Mini Pro"],"36a7:a870":["wlmouse","WLMouse Beast X Pro"],"36a7:a871":["wlmouse","WLMouse Beast X Pro"],"36a7:a872":["wlmouse","WLMouse Strider"],"36a7:a873":["wlmouse","WLMouse Strider"],"36a7:a874":["wlmouse","WLMouse Ying"],"36a7:a875":["wlmouse","WLMouse Ying"],"36a7:a878":["wlmouse","WLMouse Sword X"],"36a7:a879":["wlmouse","WLMouse Sword X"],"36a7:a880":["wlmouse","WLMouse Beast X Max"],"36a7:a881":["wlmouse","WLMouse Beast X Max"],"36a7:a882":["wlmouse"],"36a7:a883":["wlmouse","WLMouse Beast X"],"36a7:a884":["wlmouse","WLMouse Beast X"],"36a7:a885":["wlmouse","WLMouse Beast X Mini"],"36a7:a886":["wlmouse","WLMouse Beast X Mini"],"36a7:a887":["wlmouse","WLMouse Beast X 4K"]});
/** Ekranda anlamsız duran ekler: bağlantı türü ve çip kodu. */
const tidy=(n)=>n.replace(/\s*\((?:(?:wired|2\.4 ?g(?:hz)?|dongle|receiver|usb|retail|stm32|54h20(?: 3955)?|lm20|[\w.]+ receiver)(?: mode| receiver)?)\)/gi,"").replace("UlTRA","Ultra").trim();
/** Numaradan markası bilinemeyenler: src/core/identity.ts → SHARED. */
const shared=(k)=>/^(0c45:(8009|800a|fdfd|fefe)|1d57:fa(55|60|61)|3151:.*|a8a[45]:.*|04f3:026[ef]|3554:f523|30fa:.*|093a:522c|2717:32b0)$/.test(k);
const log=[];for(const k of new Set([...Object.keys(T),...said.keys(),...filtered,...Object.keys(HAND)])){const old=T[k],s=said.get(k),o=owners(k),mine=old?.[0];if(k==="3151:08ae"){delete T[k];continue} const names=s?.n.size?[...new Set([...s.n].filter((x)=>!/^mouse$/i.test(x)))]:old?.[2]?[old[2]]:[],sb=s&&s.b.size===1?slug([...s.b][0]):null;let kind=old?.[1]||(s?.k.size===1?[...s.k][0]:"")||(o.m.length&&!o.k.length?"m":o.k.length&&!o.m.length?"k":"");
 // ATK ve VXE'nin ortak alıcıları: içindeki mouse ancak bağlanınca bilinir.
 const both=k.startsWith("373b:")&&!sb&&!names.length&&!mine;
 if(shared(k)||both){T[k]=["",kind];continue}
 const own=[...new Set([...o.m,...o.k])].filter((x)=>!["SinoWealth","GearHub","Kmart","moddoMOUSE","IPI"].includes(x));let b=sb,n="";
 if(!b)b=own.length===1&&!(mine&&own[0]==="ATK")?slug(own[0]):mine??null;
 if(HAND[k]){[b,n=""]=HAND[k];kind||="m"}else if(b){const r=names.map((x)=>real(b,x)),bs=[...new Set(r.map((x)=>x[0]))];if(bs.length===1)b=bs[0];else if(bs.length>1){log.push("karışık "+k+" "+r.map((x)=>x[1]).join(" / "));T[k]=["",kind||"m"];continue}if(r.length===1)n=tidy(r[0][1])}
 if(!b){log.push("markasız "+k+" "+own);continue} if(/receiver|dongle|^mouse$|\bnk mouse\b/i.test(n))n="";
 if(mine&&mine!==b)log.push(`düzeldi ${k} ${mine} → ${b} ${n}`);if(!old)log.push(`yeni ${k} ${b} ${n}`);T[k]=[b,kind,...(n?[n]:[])]}
console.log(log.join("\n"));
writeFileSync(new URL("../src/core/ids.json",import.meta.url),"{\n"+Object.entries(T).sort().map(([k,v])=>JSON.stringify(k)+":"+JSON.stringify(v)).join(",\n")+"\n}\n");console.log(l.length,Object.keys(T).length);
