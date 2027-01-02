/* Sanal AsiaHorse Umbra hub. Belgelenen huyları vardır: 0 numaralı paket onu düşürür, ışığı verince yeniden bağlanır. Tarayıcıda da çalışır. */
export function makeUmbra(leds = [12, 12, 0, 16, 0, 0, 24, 0, 0, 30]) {
  const world = { devices: [], log: [], errors: [], software: false, fan: null, fanSoftware: false, frame: [], dead: false, silent: false };
  const make = () => {
    const ears = new Set();
    const d = {
      vendorId: 0x1a86, productId: 0xfe05, productName: "USBFAN", opened: false, gone: false,
      collections: [{ usagePage: 0xff00, usage: 1, children: [], inputReports: [], outputReports: [], featureReports: [] }],
      async open() { if (d.gone) throw new Error("yok"); d.opened = true; },
      async close() { d.opened = false; },
      addEventListener: (_t, f) => ears.add(f),
      removeEventListener: (_t, f) => ears.delete(f),
      async sendReport(id, data) {
        if (d.gone || !d.opened || world.dead) throw new Error("hub yok");
        const p = [...data];
        if (id !== 0 || p.length !== 64) world.errors.push("boy");
        const end = p[0] === 0x52 ? p[2] - 1 : 63;
        if ((p.slice(0, end).reduce((a, b) => a + b, 0) & 255) !== p[end]) world.errors.push("sağlama");
        const reply = (...b) => { if (!world.silent) setTimeout(() => { const v = new DataView(new ArrayBuffer(64)); [0x52, 0x42, 60, 0, ...b].forEach((x, i) => v.setUint8(i, x)); for (const f of [...ears]) f({ data: v }); }, 1); };
        if (p[0] === 0x88) {
          if (p[2] === 0) { world.dead = true; world.errors.push("0 numaralı paket"); return; }
          if (!world.software) world.errors.push("izinsiz boyama");
          if (p[2] === 1) world.frame = [];
          for (let i = 0; i < 20; i++) world.frame.push(p.slice(3 + i * 3, 6 + i * 3));
          world.frames = (world.frames ?? 0) + (p[2] === p[1] ? 1 : 0);
          return;
        }
        const body = p.slice(4, end);
        world.log.push(body.map((b) => b.toString(16).padStart(2, "0")).join(" "));
        if (body[0] === 0) reply(0);
        else if (body[0] === 1) reply(1, 0xff, ...leds.flatMap((n, i) => [n, 0, 0, i, 0]));
        else if (body[0] === 0xfd) {
          world.software = true; world.fanSoftware = false; d.gone = true; d.opened = false; world.devices.length = 0;
          setTimeout(() => world.devices.push(make()), 900);
        } else if (body[0] === 8) world.fanSoftware = body[1] === 1;
        else if (body[0] === 0xfb) world.fan = body[1];
        else world.errors.push("bilinmeyen komut");
      },
    };
    return d;
  };
  world.devices.push(make());
  return world;
}
