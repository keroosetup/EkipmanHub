/** Kayan pencereli ortalama (kutu bulanıklığı): önce satırlar, sonra sütunlar. Kenarda yalnızca içerideki noktalar sayılır. */
export function blur(source: Float32Array, w: number, h: number, r: number): Float32Array {
  const rows = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) average(source, rows, y * w, 1, w, r);
  for (let x = 0; x < w; x++) average(rows, out, x, w, h, r);
  return out;
}
function average(from: Float32Array, to: Float32Array, base: number, stride: number, length: number, r: number): void {
  let sum = 0;
  let count = 0;
  for (let k = -r; k < length; k++) {
    if (k + r < length) {
      sum += from[base + (k + r) * stride]!;
      count++;
    }
    if (k - r - 1 >= 0) {
      sum -= from[base + (k - r - 1) * stride]!;
      count--;
    }
    if (k >= 0) to[base + k * stride] = sum / count;
  }
}
