import { ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LAMPS } from "../adapters/receiver";
import { tx } from "../core/dil";
import { convert, CROP, fitZoom, place, sendSeconds, sizeText, type Crop } from "../core/dongle-image";
import { dongleImages, type LiveSession } from "../core/store";
import type { MouseSettingKey } from "../core/settings";
import type { DongleImage, DongleScreen, LightingState, MouseClient, MouseState } from "../core/types";
import { Caps, LightEditor, OnOff, Row, Slider } from "./parts";

export const hasDongle = (s: MouseState): boolean => !!(s.dongleLight || s.dongleScreen || s.dongleLamps);
const LAMP_COLOR = ["transparent", "#59c878", "#eab35c", "#6ea8ff"];

/** Işığın o anki hali, küçük bir alıcı çizimi üstünde canlı görünür. */
function DongleArt({ light, lamps, screen, battery, first }: { light?: LightingState | null; lamps?: number[] | null; screen?: DongleScreen | null; battery: number | null; first: Pic | null }) {
  const at = screen && first ? place(first.w, first.h, screen.width, screen.height, first.crop) : null;
  const mode = light?.mode ?? "", off = !light || /^(Kapalı|Off)$/.test(mode), pil = /pil/i.test(mode);
  const move = /nefes|yanıp/i.test(mode) ? "glow-breathe" : /döngü|tayf|neon|dalga|kayan|akış|kovalama|yoyo|renkli/i.test(mode) ? "glow-cycle" : "";
  const color = off ? "var(--color-line)" : pil ? ((battery ?? 100) > 50 ? "#59c878" : (battery ?? 100) > 20 ? "#eab35c" : "#ee8379") : light?.color && (!light.colorModes || light.colorModes.includes(mode)) ? light.color : move === "glow-cycle" ? "#ff5a5a" : "#f2f2f2";
  const strong = off ? 0 : light?.brightness != null ? 0.25 + (light.brightness / 100) * 0.75 : 1;
  return (
    <svg viewBox="0 0 220 150" className="h-36 w-52 shrink-0" role="img" aria-label={tx("Alıcının önizlemesi")}>
      <rect x="4" y="52" width="46" height="46" rx="3" fill="#8f949c" /><rect x="12" y="62" width="10" height="8" fill="#3a3d42" /><rect x="12" y="80" width="10" height="8" fill="#3a3d42" />
      <rect x="48" y="22" width="164" height="106" rx="18" fill="#17181b" stroke="#4a4d53" strokeWidth="2" />
      {screen ? <><rect x="66" y="38" width="128" height="68" rx="5" fill={screen.enabled ? "#0b2233" : "#050505"} />{at && screen.enabled && screen.home === "media" ? <svg x="66" y="38" width="128" height="68" viewBox={`0 0 ${screen.width} ${screen.height}`}><rect width={screen.width} height={screen.height} fill={first!.crop.back} /><image href={first!.url} x={at.x} y={at.y} width={at.w} height={at.h} preserveAspectRatio="none" /></svg> : <text x="130" y="77" textAnchor="middle" fontSize="13" fontWeight="600" fill={screen.enabled ? "#d7ecff" : "#55585e"}>{screen.enabled ? { "mouse-stats": "Mouse", "usb-monitor": "USB", media: tx("Resmin") }[screen.home] : tx("Kapalı")}</text>}</> : null}
      {lamps ? lamps.map((n, i) => <circle key={i} cx={100 + i * 30} cy="75" r="7" fill={LAMP_COLOR[n]} stroke="#4a4d53" strokeWidth="2" />) : null}
      {light && <g className={move} style={{ color }}><rect x="60" y={screen ? 114 : 70} width="140" height={screen ? 5 : 10} rx="5" fill="currentColor" opacity={strong} /><rect x="54" y={screen ? 108 : 60} width="152" height={screen ? 17 : 30} rx="12" fill="currentColor" opacity={strong * 0.22} /></g>}
    </svg>
  );
}

export function DonglePanel({ id, session, set, row }: { id: string; session: LiveSession; set(k: MouseSettingKey, v: unknown): Promise<boolean>; row(k: MouseSettingKey): object }) {
  const s = session.status as MouseState, c = session.client as MouseClient | null, light = s.dongleLight, screen = s.dongleScreen, [first, setFirst] = useState<Pic | null>(null);
  // Mouse'un kendi ışığında renk varsa tek tuşla alıcıya taşınır.
  const mouse = [s.lighting, ...(s.zones ?? [])].find((l) => l?.color && !/^(Kapalı|Off)$/.test(l.mode ?? "")), match = light?.color != null && mouse?.color && mouse.color.toLowerCase() !== light.color.toLowerCase();
  const fixed = light?.colorModes?.find((m) => /^Sabit$/.test(m)) ?? light?.colorModes?.[0];
  return (
    <>
      <div className="flex flex-wrap items-center gap-6 border-b border-line/60 py-5"><DongleArt light={light} lamps={s.dongleLamps} screen={screen} battery={s.batteryPercent} first={first} />
        <div className="min-w-0 flex-1 basis-72"><h2 className="text-lg font-semibold">{tx("Alıcın")}</h2><p className="text-dim">{light?.color != null && screen ? tx("Işığının rengini ve ekranındaki resmi buradan değiştirirsin.") : screen ? tx("Ekranında ne görüneceğini buradan seçersin.") : light?.color != null ? tx("Işığının rengini, efektini ve parlaklığını buradan seçersin.") : tx("Bu alıcının rengi değişmiyor, ışığın neyi göstereceğini seçebilirsin.")}</p>
          {match && <button type="button" className="cap mt-3 flex items-center gap-2" onClick={() => void set("dongleLight", { ...light!, mode: light!.colorModes && !light!.colorModes.includes(light!.mode ?? "") ? fixed! : light!.mode, color: mouse!.color })}><span className="size-3.5 rounded-full border border-line" style={{ background: mouse!.color! }} />{tx("Mouse'un rengiyle aynı yap")}</button>}</div></div>
      {light && <Row label={tx("Alıcı ışığı")} help={light.color != null ? tx("Dongle üzerindeki LED.") : tx("Işık hangi bilgiyi göstersin?")} {...row("dongleLight")}><LightEditor light={light} onChange={(l) => set("dongleLight", l)} /></Row>}
      {s.dongleLamps && <Row label={tx("Alıcı ışıkları")} help={tx("Üç küçük ışığın her biri ayrı bir bilgi gösterebilir.")} {...row("dongleLamps")}>{s.dongleLamps.map((n, i) => <div key={i} className="flex items-center gap-3"><span className="w-20 shrink-0 text-dim">{tx("{0}. ışık", i + 1)}</span><Caps label={tx("{0}. ışık", i + 1)} options={LAMPS.map((t, v) => ({ value: v, label: tx(t) }))} value={n} onPick={(v) => void set("dongleLamps", s.dongleLamps!.map((x, k) => (k === i ? v : x)))} /></div>)}</Row>}
      {screen && <>
        <Row label={tx("Ekran")} {...row("dongleScreen")}><OnOff label={tx("Ekran")} value={screen.enabled} onPick={(enabled) => void set("dongleScreen", { ...screen, enabled })} />
          {screen.enabled && <><div className="flex items-center gap-3"><span className="w-20 shrink-0 text-dim">{tx("Gösterdiği")}</span><Caps label={tx("Gösterdiği")} options={[{ value: "mouse-stats" as const, label: tx("Mouse bilgileri") }, { value: "usb-monitor" as const, label: tx("USB göstergesi") }, { value: "media" as const, label: tx("Kendi resmin") }]} value={screen.home} onPick={(home) => void set("dongleScreen", { ...screen, home })} /></div>
            <label className="flex cursor-pointer items-center gap-3"><input type="checkbox" className="accent-teal" checked={screen.doubleTap} onChange={(e) => void set("dongleScreen", { ...screen, doubleTap: e.target.checked })} />{tx("Ekrana iki kez dokununca üreticinin sayfası açılsın")}</label></>}</Row>
        {c?.writeDongleImages && <Pictures id={id} screen={screen} onFirst={setFirst} show={() => { if (!screen.enabled || screen.home !== "media") void set("dongleScreen", { ...screen, enabled: true, home: "media" }); }} />}</>}
    </>
  );
}

interface Pic { key: number; file: File; url: string; w: number; h: number; crop: Crop }
/** Alıcının ekranına gidecek resimler: sürükleyerek yerleştirilir, yakınlaştırılır, sonra hepsi birden gönderilir. */
function Pictures({ id, screen, onFirst, show }: { id: string; screen: DongleScreen; onFirst(p: Pic | null): void; show(): void }) {
  const [list, setList] = useState<Pic[]>([]), [at, setAt] = useState(0), [busy, setBusy] = useState<{ text: string; done: number } | null>(null), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null), [stored, setStored] = useState<{ url: string; text: string }[] | null>(null);
  const input = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; y: number; crop: Crop } | null>(null), next = useRef(0), alive = useRef(true), urls = useRef<string[]>([]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; for (const u of urls.current) URL.revokeObjectURL(u); }; }, []);
  useEffect(() => { onFirst(list[0] ?? null); }, [list, onFirst]);
  const keep = (b: Blob) => { const u = URL.createObjectURL(b); urls.current.push(u); return u; };
  const now = list[Math.min(at, list.length - 1)], edit = (crop: Partial<Crop>) => setList((l) => l.map((p) => (p.key === now?.key ? { ...p, crop: { ...p.crop, ...crop } } : p)));
  const add = async (files: Iterable<File>) => {
    setNote(null); const fresh: Pic[] = []; let bad = 0;
    for (const file of [...files].slice(0, screen.slots - list.length)) { const url = keep(file), img = new Image(); img.src = url; try { await img.decode(); fresh.push({ key: next.current++, file, url, w: img.naturalWidth || screen.width, h: img.naturalHeight || screen.height, crop: CROP }); } catch { bad++; } }
    if (fresh.length) { setAt(list.length); setList((l) => [...l, ...fresh]); } if (bad) setNote({ ok: false, text: tx("Bu dosya resim olarak açılamadı. PNG, JPG, GIF veya WebP seç.") });
  };
  const send = async () => {
    setNote(null);
    try {
      const out: DongleImage[] = []; for (const [i, p] of list.entries()) out.push(await convert(p.file, screen.width, screen.height, p.crop, screen.fast ? 90 : 30, (d) => setBusy({ text: tx("Resim hazırlanıyor"), done: (i + d) / list.length })));
      const bytes = out.reduce((n, x) => n + x.data.length, 0); if (bytes > screen.maxBytes) throw new Error(tx("Resimler toplam {0} tuttu, alıcı en fazla {1} alıyor. Birini çıkar veya daha kısa bir GIF seç.", sizeText(bytes), sizeText(screen.maxBytes)));
      const left = sendSeconds(bytes, screen.fast); setBusy({ text: tx("Alıcıya gönderiliyor, yaklaşık {0} saniye. Alıcıyı çıkarma.", left), done: 0 });
      await dongleImages(id, (c) => c.writeDongleImages!(out, (done) => alive.current && setBusy({ text: tx("Alıcıya gönderiliyor, yaklaşık {0} saniye. Alıcıyı çıkarma.", Math.max(1, Math.round(left * (1 - done)))), done })));
      setNote({ ok: true, text: tx("Resimler alıcıya gönderildi. Alıcının ekranına bak.") }); setStored(null); show();
    } catch (e) { setNote({ ok: false, text: tx("Gönderilemedi: {0}", e instanceof Error ? e.message : String(e)) }); } finally { setBusy(null); }
  };
  const read = async () => {
    setNote(null); setBusy({ text: tx("Alıcıdaki resimler okunuyor"), done: 0 });
    try { const got = await dongleImages(id, (c) => c.readDongleImages!((done) => alive.current && setBusy({ text: tx("Alıcıdaki resimler okunuyor"), done }))); setStored(got.map((g) => ({ url: g.format === "rgb565" ? "" : keep(new Blob([g.data as Uint8Array<ArrayBuffer>], { type: `image/${g.format}` })), text: `${g.format.toUpperCase()}, ${sizeText(g.data.length)}` }))); }
    catch (e) { setNote({ ok: false, text: tx("Okunamadı: {0}", e instanceof Error ? e.message : String(e)) }); } finally { setBusy(null); }
  };
  const clear = async () => { setNote(null); setBusy({ text: tx("Alıcıdaki resimler siliniyor"), done: 1 }); try { await dongleImages(id, (c) => c.clearDongleImages!()); setStored([]); setNote({ ok: true, text: tx("Alıcıdaki resimler silindi, kendi görüntüsüne döndü.") }); } catch (e) { setNote({ ok: false, text: tx("Silinemedi: {0}", e instanceof Error ? e.message : String(e)) }); } finally { setBusy(null); } };
  const W = 384, H = Math.round((W * screen.height) / screen.width), low = now ? fitZoom(now.w, now.h, screen.width, screen.height) : 1, p = now && place(now.w, now.h, W, H, now.crop);
  return (
    <Row label={tx("Ekran resmi")} help={tx("Fotoğraf veya GIF. İlk resim ana ekranda durur, diğerleri sırayla rastgele çıkar. En fazla {0} resim.", screen.slots)}>
      <div className="flex w-full flex-wrap items-start gap-6"
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void add(e.dataTransfer.files); }}>
        <div>
          <div ref={box} className={`relative touch-none overflow-hidden rounded-lg border border-line ${now ? "cursor-grab active:cursor-grabbing" : ""}`} style={{ width: W, height: H, background: now?.crop.back ?? "var(--field)" }}
            onPointerDown={(e) => { if (!now) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, crop: now.crop }; }}
            onPointerMove={(e) => { const d = drag.current; if (!d || !p) return; const move = (delta: number, free: number, from: number) => (free < 1 ? 0 : Math.max(-1, Math.min(1, from + (delta * 2) / free))); edit({ x: move(e.clientX - d.x, Math.abs(p.w - W), d.crop.x), y: move(e.clientY - d.y, Math.abs(p.h - H), d.crop.y) }); }}
            onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
            {now && p ? <img src={now.url} alt={tx("Alıcı ekranının önizlemesi")} draggable={false} className="pointer-events-none absolute max-w-none" style={{ left: p.x, top: p.y, width: p.w, height: p.h }} /> : <button type="button" className="absolute inset-0 grid cursor-pointer place-items-center text-dim hover:text-legend" onClick={() => input.current?.click()}><span className="flex flex-col items-center gap-2"><ImagePlus size={28} />{tx("Resim seç veya buraya sürükle")}</span></button>}
          </div>
          {list.length > 0 && <ul className="mt-3 flex gap-2">{list.map((x, i) => <li key={x.key} className="relative"><button type="button" aria-label={i ? tx("{0}. resmi düzenle", i + 1) : tx("Ana resmi düzenle")} aria-pressed={x.key === now?.key} className="block h-10 w-16 cursor-pointer overflow-hidden rounded border border-line aria-pressed:outline-2 aria-pressed:outline-teal" onClick={() => setAt(i)}><img src={x.url} alt="" className="h-full w-full object-cover" /></button></li>)}
            {list.length < screen.slots && <li><button type="button" title={tx("Resim ekle")} aria-label={tx("Resim ekle")} className="grid h-10 w-16 cursor-pointer place-items-center rounded border border-dashed border-line text-dim hover:text-legend" onClick={() => input.current?.click()}><ImagePlus size={17} /></button></li>}</ul>}
          <input ref={input} type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden onChange={(e) => { void add(e.target.files ?? []); e.target.value = ""; }} />
        </div>
        {now && <div className="flex min-w-64 flex-1 flex-col gap-4"><p className="truncate">{now.file.name}, {sizeText(now.file.size)}</p>
          <div className="flex items-center gap-3"><span className="w-20 shrink-0 text-dim">{tx("Yakınlık")}</span><input type="range" aria-label={tx("Yakınlık")} className="min-w-0 max-w-60 flex-1" min={low} max={Math.max(3, low + 1)} step={0.01} value={now.crop.zoom} onChange={(e) => edit({ zoom: Number(e.target.value) })} /></div>
          <div className="flex flex-wrap gap-2"><button type="button" className="cap" onClick={() => edit({ zoom: 1, x: 0, y: 0 })}>{tx("Ekranı doldur")}</button><button type="button" className="cap" onClick={() => edit({ zoom: low, x: 0, y: 0 })}>{tx("Tamamını sığdır")}</button><button type="button" className="cap flex items-center gap-1.5" onClick={() => { setList(list.filter((x) => x.key !== now.key)); setAt(0); }}><Trash2 size={15} />{tx("Bu resmi çıkar")}</button></div>
          <label className="flex items-center gap-3"><span className="w-20 text-dim">{tx("Boşluk rengi")}</span><input type="color" value={now.crop.back} onChange={(e) => edit({ back: e.target.value })} /></label></div>}
      </div>
      <div className="flex flex-wrap items-center gap-3 pb-1"><button type="button" className="cap cap-main" disabled={!list.length || !!busy} onClick={() => void send()}>{tx("Alıcıya gönder")}</button><button type="button" className="cap" disabled={!!busy} onClick={() => void read()}>{tx("Alıcıdaki resimleri göster")}</button><button type="button" className="cap" disabled={!!busy} onClick={() => void clear()}>{tx("Alıcıdakileri sil")}</button></div>
      {list.length > 0 && !busy && <p className="text-[13px] text-dim">{tx("Gönderince alıcıdaki eski resimlerin yerine geçer.")}{!screen.fast && ` ${tx("Bu alıcı yavaş bağlantıda, GIF birkaç dakika sürebilir.")}`}</p>}
      {busy && <div role="status" className="w-full max-w-md"><p className="mb-1.5">{busy.text}</p><div className="h-2 overflow-hidden rounded-full bg-cap"><div className="h-full bg-teal transition-[width] duration-200" style={{ width: `${Math.round(busy.done * 100)}%` }} /></div></div>}
      {note && <p role="status" className={note.ok ? "text-teal" : "text-red"}>{note.text}</p>}
      {stored && (stored.length ? <ul className="flex flex-wrap gap-4">{stored.map((x, i) => <li key={i} className="text-[13px] text-dim">{x.url ? <img src={x.url} alt={tx("Alıcıdaki {0}. resim", i + 1)} className="mb-1 h-20 rounded border border-line" /> : <span className="mb-1 grid h-20 w-36 place-items-center rounded border border-line">{tx("Önizlemesi yok")}</span>}{x.text}</li>)}</ul> : <p className="text-dim">{tx("Alıcıda senin yüklediğin resim yok.")}</p>)}
    </Row>
  );
}
