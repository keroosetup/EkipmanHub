import { parse } from "@babel/parser"; import tr from "@babel/traverse"; import MagicString from "magic-string"; import { readFileSync, writeFileSync } from "node:fs";
const traverse = tr.default ?? tr, write = process.argv[2] === "yaz", files = process.argv.slice(3);
const TRK = /[çğıöşüÇĞİÖŞÜ]/, WORD = /\p{L}{2,}/u;
const skipAttr = /^(className|id|key|type|role|style|d|viewBox|fill|stroke|href|src|htmlFor|name|dir|lang|accept|data-.*|aria-(live|pressed|expanded|selected|current|hidden|valuemin|valuemax|valuenow))$/;
const human = (s) => { const t = s.trim(); if (/(^|\s)(bg|text|grid|w|h|px|py|min|max|flex|hover|border)[-:]/.test(t) || /^(Escape|Wired|Wireless|Hz|Hub|WASD|RT)$/.test(t) || /Archivo/.test(t)) return false; if (!WORD.test(t) || /^[a-z0-9_.:/#-]+$/.test(t) || /^(https?:|data:|\.|\/)/.test(t)) return false; return TRK.test(t) || /^[A-Z][a-z]+( |$)/.test(t) || / [a-z]{3,}/.test(t); };
const all = new Map();
for (const f of files) {
  const code = readFileSync(f, "utf8"), ast = parse(code, { sourceType: "module", plugins: ["typescript", ...(f.endsWith("x") ? ["jsx"] : [])] }), ms = new MagicString(code); let n = 0;
  const note = (k, how) => { if (!all.has(k)) all.set(k, how + " " + f.split("/").pop()); n++; };
  const inside = (p, test) => !!p.findParent(test);
  traverse(ast, {
    JSXText(p) { const raw = p.node.value; if (!human(raw) && !(WORD.test(raw) && raw.trim())) return; const lead = /^\s*/.exec(raw)[0], tail = /\s*$/.exec(raw)[0], k = raw.trim().replace(/\s*\n\s*/g, " "); if (!k) return; note(k, "jsx"); const l = lead && !lead.includes("\n") ? '{" "}' : "", r = tail && !tail.includes("\n") ? '{" "}' : ""; ms.overwrite(p.node.start, p.node.end, `${lead.includes("\n") ? lead : ""}${l}{tx(${JSON.stringify(k)})}${r}${tail.includes("\n") ? tail : ""}`); },
    StringLiteral(p) {
      const s = p.node.value, par = p.parent; if (p.parentPath.isImportDeclaration() || p.parentPath.isExportNamedDeclaration() || inside(p, (q) => q.isTSType?.() || q.isTSTypeAnnotation?.() || q.isTSLiteralType?.())) return;
      if (par.type === "JSXAttribute") { if (skipAttr.test(par.name.name) || !(human(s) || (WORD.test(s) && /^(label|title|help|aria-label|placeholder|alt)$/.test(par.name.name)))) return; note(s, "attr"); ms.overwrite(p.node.start, p.node.end, `{tx(${JSON.stringify(s)})}`); return; }
      if ((par.type === "ObjectProperty" && par.key === p.node) || inside(p, (q) => q.isJSXAttribute() && skipAttr.test(q.node.name.name)) || (par.type === "CallExpression" && par.callee.name === "tx")) return; if (!human(s)) return;
      note(s, "str"); ms.overwrite(p.node.start, p.node.end, `tx(${JSON.stringify(s)})`);
    },
    TemplateLiteral(p) {
      if (p.parentPath.isTaggedTemplateExpression() || inside(p, (q) => q.isJSXAttribute() && skipAttr.test(q.node.name.name))) return; const q = p.node.quasis.map((x) => x.value.cooked); if (!q.some((x) => human(x) || TRK.test(x) || /\p{L}{3,}/u.test(x) && / /.test(x))) return; if (/(flex|grid|text-|bg-|px-|border|rounded)/.test(q.join(" "))) return;
      const k = q.reduce((a, x, i) => a + (i ? `{${i - 1}}` : "") + x, ""); note(k, "tpl"); const ex = p.node.expressions, le = ex.at(-1); if (!le) { ms.overwrite(p.node.start, p.node.end, `tx(${JSON.stringify(k)})`); return; } ex.forEach((e, i) => ms.overwrite(i ? ex[i - 1].end : p.node.start, e.start, i ? ", " : `tx(${JSON.stringify(k)}, `)); if (le) ms.overwrite(le.end, p.node.end, ")"); 
    },
  });
  if (write && n) writeFileSync(f, ms.toString()); if (!write) console.error(f, n);
}
if (!write) for (const [k, h] of all) console.log(h + "\t" + JSON.stringify(k));
