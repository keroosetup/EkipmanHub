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
const T={};for(const x of l){if(x.pid<0x20)continue;const b=brandOf(x),n=x.names.length===1&&/[a-z]{2}|\d/i.test(x.names[0])&&!/receiver|test|^mouse$/i.test(x.names[0])?x.names[0]:"",k=x.roots.length===1?x.roots[0]:"";if(b)T[hex(x.vid)+":"+hex(x.pid)]=[b,k,...(n?[n]:[])]}
writeFileSync(new URL("../src/core/ids.json",import.meta.url),"{\n"+Object.entries(T).sort().map(([k,v])=>JSON.stringify(k)+":"+JSON.stringify(v)).join(",\n")+"\n}\n");console.log(l.length,Object.keys(T).length);
