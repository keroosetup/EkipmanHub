// ../bg/yeni.ts
var import_node_fs = require("node:fs");

// src/core/cutout.ts
function cutBackground(px, w, h, holes = false) {
  if (w < 8 || h < 8) return false;
  const edge = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  let clear = 0;
  const sum = [0, 0, 0], light = [];
  for (const p of edge) {
    const i = p * 4;
    if (px[i + 3] < 200) {
      clear++;
      continue;
    }
    if (Math.min(px[i], px[i + 1], px[i + 2]) > 160) {
      light.push(p);
      sum[0] += px[i];
      sum[1] += px[i + 1];
      sum[2] += px[i + 2];
    }
  }
  if (clear > edge.length * 0.3 || light.length < edge.length * 0.6) return false;
  const bg = sum.map((s) => s / light.length);
  const far = (p) => {
    const i = p * 4;
    return Math.max(Math.abs(px[i] - bg[0]), Math.abs(px[i + 1] - bg[1]), Math.abs(px[i + 2] - bg[2]));
  };
  const noise = light.map(far).sort((a, b) => a - b)[Math.floor(light.length * 0.98)], HARD = Math.min(14, Math.max(3, Math.ceil(noise * 1.5) + 2));
  const seen = new Uint8Array(w * h), queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  for (const p of light) if (!seen[p] && far(p) <= HARD) {
    seen[p] = 1;
    queue[tail++] = p;
  }
  const rim = [];
  while (head < tail) {
    const p = queue[head++], x = p % w;
    for (const n of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
      if (n < 0 || n >= w * h || seen[n]) continue;
      if (far(n) <= HARD) {
        seen[n] = 1;
        queue[tail++] = n;
      } else {
        seen[n] = 2;
        rim.push(n);
      }
    }
  }
  if (holes) {
    const tried = new Uint8Array(w * h);
    for (let s = 0; s < w * h; s++) {
      if (seen[s] === 1 || tried[s] || far(s) > HARD) continue;
      const part = [s];
      let flat = 0;
      tried[s] = 1;
      for (let at = 0; at < part.length; at++) {
        const p = part[at], x = p % w;
        if (far(p) <= Math.max(1, noise)) flat++;
        for (const n of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (n >= 0 && n < w * h && !tried[n] && seen[n] !== 1 && far(n) <= HARD) {
          tried[n] = 1;
          part.push(n);
        }
      }
      if (part.length < w * h * 15e-4 || flat < part.length * 0.75) continue;
      for (const p of part) {
        seen[p] = 1;
        queue[tail++] = p;
      }
      for (const p of part) for (const n of [p - 1, p + 1, p - w, p + w]) if (n >= 0 && n < w * h && !seen[n]) {
        seen[n] = 2;
        rim.push(n);
      }
    }
  }
  const label = new Uint8Array(w * h), stack = new Int32Array(w * h), dust = Math.max(12, w * h * 6e-4);
  for (let s = 0; s < w * h; s++) {
    if (seen[s] === 1 || label[s]) continue;
    let n = 0, at = 0;
    stack[n++] = s;
    label[s] = 1;
    while (at < n) {
      const p = stack[at++], x = p % w;
      for (const m of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (m >= 0 && m < w * h && !label[m] && seen[m] !== 1) {
        label[m] = 1;
        stack[n++] = m;
      }
    }
    if (n < dust) for (let i = 0; i < n; i++) {
      seen[stack[i]] = 1;
      queue[tail++] = stack[i];
    }
  }
  if (tail > w * h * 0.94 || tail < w * h * 0.05) return false;
  const lum = (p) => {
    const i = p * 4;
    return (px[i] + px[i + 1] + px[i + 2]) / 3;
  }, grey = (p) => {
    const i = p * 4;
    return Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) <= 12;
  };
  const base = (bg[0] + bg[1] + bg[2]) / 3;
  const reach = Math.max(20, Math.max(w, h) * 0.08);
  for (const step of [5, 3, 2, 1.2]) {
    const mark = new Uint8Array(w * h), soft = [];
    let at = 0, depth = 0, layer = 0;
    for (const p of rim) if (seen[p] !== 1 && grey(p) && base - lum(p) <= HARD + 6) {
      mark[p] = 1;
      soft.push(p);
    }
    layer = soft.length;
    while (at < soft.length) {
      if (at === layer) {
        layer = soft.length;
        if (++depth > reach) break;
      }
      const p = soft[at++], x = p % w, l = lum(p);
      for (const n of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (n >= 0 && n < w * h && !mark[n] && seen[n] !== 1 && px[n * 4 + 3] > 200 && grey(n) && lum(n) > 110 && Math.abs(lum(n) - l) <= step) {
        mark[n] = 1;
        soft.push(n);
      }
    }
    if (at < soft.length || soft.length > (w * h - tail) * 0.7) continue;
    for (const p of soft) {
      const i = p * 4, a = Math.max(0, 1 - lum(p) / base);
      seen[p] = 3;
      px[i] = px[i + 1] = px[i + 2] = 0;
      px[i + 3] = Math.round(a * 255);
    }
    break;
  }
  const src = new Uint8ClampedArray(px), out = (p) => seen[p] === 1 || seen[p] === 3, from = (p) => {
    const i = p * 4;
    return Math.max(Math.abs(src[i] - bg[0]), Math.abs(src[i + 1] - bg[1]), Math.abs(src[i + 2] - bg[2]));
  };
  const near = (p) => {
    const x = p % w;
    return [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w].filter((n) => n >= 0 && n < w * h);
  };
  const first = /* @__PURE__ */ new Set(), second = /* @__PURE__ */ new Set();
  for (let i = 0; i < tail; i++) for (const n of near(queue[i])) if (!out(n)) first.add(n);
  for (const p of rim) if (seen[p] === 3) {
    for (const n of near(p)) if (!out(n)) first.add(n);
  }
  for (const p of first) for (const n of near(p)) if (!out(n) && !first.has(n)) second.add(n);
  for (const [band, reach2] of [[first, 3], [second, 2]]) for (const p of band) {
    const x = p % w, y = (p - x) / w, d = from(p);
    let top = d, at = p;
    for (let dy = -reach2; dy <= reach2; dy++) for (let dx = -reach2; dx <= reach2; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx, v = out(n) ? 0 : from(n);
      if (v > top) {
        top = v;
        at = n;
      }
    }
    if (band === second && (top < 60 || d > top * 0.75)) continue;
    const i = p * 4;
    for (let c = 0; c < 3; c++) px[i + c] = src[at * 4 + c];
    px[i + 3] = Math.round(d / Math.max(1, top) * 255);
  }
  for (let i = 0; i < tail; i++) px[queue[i] * 4 + 3] = 0;
  return true;
}

// src/core/isolate.ts
function blur(a, w, h, r) {
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let s = 0, n = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) {
        s += a[y * w + x + r];
        n++;
      }
      if (x - r - 1 >= 0) {
        s -= a[y * w + x - r - 1];
        n--;
      }
      if (x >= 0) t[y * w + x] = s / n;
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) {
        s += t[(y + r) * w + x];
        n++;
      }
      if (y - r - 1 >= 0) {
        s -= t[(y - r - 1) * w + x];
        n--;
      }
      if (y >= 0) o[y * w + x] = s / n;
    }
  }
  return o;
}
function onlyProduct(px, w, h, share, fill = false) {
  const n = w * h, label = new Int32Array(n), stack = new Int32Array(n), parts = [];
  const near = (p, f) => {
    const x = p % w;
    if (x > 0) f(p - 1);
    if (x < w - 1) f(p + 1);
    if (p >= w) f(p - w);
    if (p < n - w) f(p + w);
  };
  for (let s = 0; s < n; s++) {
    if (label[s] || px[s * 4 + 3] < 128) continue;
    const id = parts.length + 1;
    let len2 = 0;
    stack[len2++] = s;
    label[s] = id;
    for (let at = 0; at < len2; at++) near(stack[at], (m) => {
      if (!label[m] && px[m * 4 + 3] >= 128) {
        label[m] = id;
        stack[len2++] = m;
      }
    });
    parts.push({ id, size: len2 });
  }
  const top = Math.max(0, ...parts.map((p) => p.size)), keep = new Set(parts.filter((p) => p.size >= top * share).map((p) => p.id));
  const dist = new Uint8Array(n).fill(9);
  let len = 0, area = 0, edge = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let p = 0; p < n; p++) if (keep.has(label[p])) {
    dist[p] = 0;
    stack[len++] = p;
    area++;
    const x = p % w, y = (p - x) / w;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (!x || !y || x === w - 1 || y === h - 1) edge++;
  }
  for (let at = 0; at < len; at++) {
    const p = stack[at];
    if (dist[p] >= 2) continue;
    near(p, (m) => {
      if (dist[m] > dist[p] + 1) {
        dist[m] = dist[p] + 1;
        stack[len++] = m;
      }
    });
  }
  for (let p = 0; p < n; p++) if (dist[p] > 2) px[p * 4 + 3] = 0;
  if (fill) {
    const out = new Uint8Array(n);
    len = 0;
    const push = (p) => {
      if (!out[p] && px[p * 4 + 3] < 128) {
        out[p] = 1;
        stack[len++] = p;
      }
    };
    for (let x = 0; x < w; x++) {
      push(x);
      push((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      push(y * w);
      push(y * w + w - 1);
    }
    for (let at = 0; at < len; at++) near(stack[at], push);
    const rim = new Uint8Array(n);
    for (let at = 0; at < len; at++) near(stack[at], (m) => {
      if (!out[m]) {
        rim[m] = 1;
        near(m, (k) => {
          if (!out[k]) rim[k] = 1;
        });
      }
    });
    for (let p = 0; p < n; p++) if (!out[p] && !rim[p]) px[p * 4 + 3] = 255;
  }
  return { parts: keep.size, area: area / n, touch: edge / (2 * (w + h)), solid: area ? area / ((x1 - x0 + 1) * (y1 - y0 + 1)) : 0, wide: area ? (x1 - x0 + 1) / (y1 - y0 + 1) : 1 };
}
function score(s, clean) {
  const full = clean && s.solid > 0.88 && s.wide > 1.9, ragged = clean && !full && s.touch > 0.08;
  return (clean ? ragged ? -0.4 : 0.6 : 0) - (s.parts - 1) * 0.25 - (full ? 0 : Math.min(1, s.touch * 8)) + Math.min(0.5, s.solid * 0.6) - (s.area < 0.05 || s.area > 0.92 ? 1 : 0) - (s.solid > 0.9 && s.wide < 1.8 ? 1.2 : 0);
}
function paleRim(px, w, h) {
  let rim = 0, pale = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x, i = p * 4;
    if (px[i + 3] < 200 || px[i - 1] > 60 && px[i + 7] > 60 && px[(p - w) * 4 + 3] > 60 && px[(p + w) * 4 + 3] > 60) continue;
    rim++;
    if (Math.min(px[i], px[i + 1], px[i + 2]) > 185) pale++;
  }
  return rim ? pale / rim : 0;
}
function smoothEdge(px, w, h) {
  const n = w * h, r = Math.max(1, Math.round(Math.max(w, h) / 900)), hard = new Float32Array(n);
  for (let p = 0; p < n; p++) hard[p] = px[p * 4 + 3] >= 128 ? 1 : 0;
  const near = (src, pick) => {
    let a = src;
    for (let k = 0; k < r; k++) {
      const o = new Float32Array(n);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const p = y * w + x;
        let v = a[p];
        if (x) v = pick(v, a[p - 1]);
        if (x < w - 1) v = pick(v, a[p + 1]);
        if (y) v = pick(v, a[p - w]);
        if (y < h - 1) v = pick(v, a[p + w]);
        o[p] = v;
      }
      a = o;
    }
    return a;
  };
  const open = near(near(hard, Math.min), Math.max);
  for (let p = 0; p < n; p++) open[p] = Math.min(open[p], hard[p]);
  const soft = blur(blur(open, w, h, r), w, h, r), deep = near(near(open, Math.min), Math.min), wide = near(open, Math.max);
  for (let p = 0; p < n; p++) {
    if (deep[p]) continue;
    const i = p * 4;
    const x = p % w, y = (p - x) / w;
    if (hard[p] && (x < 2 || y < 2 || x > w - 3 || y > h - 3)) continue;
    if (!wide[p]) {
      px[i + 3] = 0;
      continue;
    }
    px[i + 3] = Math.round(255 * Math.min(1, Math.max(0, (soft[p] - 0.42) / 0.36)));
  }
  let todo = [];
  const ok = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (deep[p] === 1) ok[p] = 1;
    else if (px[p * 4 + 3]) todo.push(p);
  }
  for (let pass = 0; pass < 4 * r + 2 && todo.length; pass++) {
    const next = [], done = [];
    for (const p of todo) {
      const x = p % w;
      let R = 0, G = 0, B = 0, c = 0;
      for (const m of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (m >= 0 && m < n && ok[m]) {
        R += px[m * 4];
        G += px[m * 4 + 1];
        B += px[m * 4 + 2];
        c++;
      }
      if (c) done.push([p, R / c, G / c, B / c]);
      else next.push(p);
    }
    for (const [p, R, G, B] of done) {
      const i = p * 4, k = pass === 0 ? 0.35 : 0.85;
      px[i] = px[i] * (1 - k) + R * k;
      px[i + 1] = px[i + 1] * (1 - k) + G * k;
      px[i + 2] = px[i + 2] * (1 - k) + B * k;
      ok[p] = 1;
    }
    todo = next;
  }
}

// ../bg/yeni.ts
var D = "/home/claude/bg/yr/";
for (const f of (0, import_node_fs.readdirSync)(D).filter((f2) => f2.endsWith(".big"))) {
  const [, w, h] = /_(\d+)x(\d+)/.exec(f).map(Number), px = new Uint8ClampedArray((0, import_node_fs.readFileSync)(D + f)), audio = /iem|kul/.test(f), t = Date.now();
  const c = cutBackground(px, w, h, audio), s = onlyProduct(px, w, h, audio ? 0.12 : 0.3);
  console.log(f, c, Date.now() - t + "ms", "solgun", paleRim(px, w, h).toFixed(2), score(s, c).toFixed(2), JSON.stringify(s));
  (0, import_node_fs.writeFileSync)(D + f + ".out", px);
  const t2 = Date.now();
  smoothEdge(px, w, h);
  console.log("kenar", Date.now() - t2);
  (0, import_node_fs.writeFileSync)(D + f + ".yeni", px);
}
