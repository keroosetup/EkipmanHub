import { ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { explain } from "../../drivers/messages";
import { errorText, PlainError } from "../../shared/errors";
import { tx } from "../../shared/i18n";
import type { DongleImage, DongleScreen } from "../../shared/types";
import { trouble } from "../../state/log";
import { dongleImages } from "../../state/sessions";
import { convert, CROP, fitZoom, place, sendSeconds, sizeText, type Crop } from "../../tools/dongle-image";
import { Labelled, Row } from "../parts/basic";

export interface Picture {
  key: number;
  file: File;
  url: string;
  w: number;
  h: number;
  crop: Crop;
}
interface Progress {
  text: string;
  done: number;
}
interface Note {
  ok: boolean;
  text: string;
}
interface Stored {
  url: string;
  text: string;
}
const PREVIEW_WIDTH = 384;
const FRAMES_FAST = 90;
const FRAMES_SLOW = 30;

interface Props {
  id: string;
  screen: DongleScreen;
  /** İlk resim, alıcı çiziminde de görünür. */
  onFirst(picture: Picture | null): void;
  onSent(): void;
}
/** Alıcının ekranına gidecek resimler: sürükleyerek yerleştirilir, yakınlaştırılır, sonra hepsi birden gönderilir. */
export function DonglePictures({ id, screen, onFirst, onSent }: Props) {
  const [list, setList] = useState<readonly Picture[]>([]);
  const [picked, setPicked] = useState(0);
  const [busy, setBusy] = useState<Progress | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [stored, setStored] = useState<readonly Stored[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  const nextKey = useRef(0);
  const urls = useRef<string[]>([]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      for (const url of urls.current) URL.revokeObjectURL(url);
      urls.current = [];
    };
  }, []);

  const change = (next: readonly Picture[]): void => {
    setList(next);
    onFirst(next[0] ?? null);
  };
  const keepUrl = (blob: Blob): string => {
    const url = URL.createObjectURL(blob);
    urls.current.push(url);
    return url;
  };
  const now = list[Math.min(picked, list.length - 1)];
  const edit = (crop: Partial<Crop>): void => change(list.map((p) => (p.key === now?.key ? { ...p, crop: { ...p.crop, ...crop } } : p)));

  const add = async (files: Iterable<File>): Promise<void> => {
    setNote(null);
    const fresh: Picture[] = [];
    let bad = false;
    for (const file of [...files].slice(0, screen.slots - list.length)) {
      const url = keepUrl(file);
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
        fresh.push({ key: nextKey.current++, file, url, w: image.naturalWidth || screen.width, h: image.naturalHeight || screen.height, crop: CROP });
      } catch {
        bad = true;
      }
    }
    if (!alive.current) return;
    if (fresh.length) {
      setPicked(list.length);
      change([...list, ...fresh]);
    }
    if (bad) setNote({ ok: false, text: tx("Bu dosya resim olarak açılamadı. PNG, JPG, GIF veya WebP seç.") });
  };

  /** Alıcıyla konuşan iş: bitince ya da olmayınca ne olduğu yazılır. Sayfadan çıkılmışsa ekrana dokunulmaz. */
  const work = async (first: Progress, failed: (reason: string) => string, job: (step: (p: Progress) => void) => Promise<void>): Promise<void> => {
    setNote(null);
    setBusy(first);
    try {
      await job((p) => {
        if (alive.current) setBusy(p);
      });
    } catch (e) {
      trouble("Alıcı ekranı", errorText(e));
      if (alive.current) setNote({ ok: false, text: failed(explain(e)) });
    } finally {
      if (alive.current) setBusy(null);
    }
  };
  const prepare = async (step: (p: Progress) => void): Promise<DongleImage[]> => {
    const out: DongleImage[] = [];
    for (const [i, p] of list.entries()) {
      const image = await convert(p.file, screen.width, screen.height, p.crop, screen.fast ? FRAMES_FAST : FRAMES_SLOW, (done) => step({ text: tx("Resim hazırlanıyor"), done: (i + done) / list.length }));
      out.push(image);
    }
    return out;
  };
  const send = (): Promise<void> =>
    work(
      { text: tx("Resim hazırlanıyor"), done: 0 },
      (reason) => tx("Gönderilemedi: {0}", reason),
      async (step) => {
        const images = await prepare(step);
        const bytes = images.reduce((n, x) => n + x.data.length, 0);
        if (bytes > screen.maxBytes) throw new PlainError(tx("Resimler toplam {0} tuttu, alıcı en fazla {1} alıyor. Birini çıkar veya daha kısa bir GIF seç.", sizeText(bytes), sizeText(screen.maxBytes)));
        const seconds = sendSeconds(bytes, screen.fast);
        const report = (done: number): void => step({ text: tx("Alıcıya gönderiliyor, yaklaşık {0} saniye. Alıcıyı çıkarma.", Math.max(1, Math.round(seconds * (1 - done)))), done });
        report(0);
        await dongleImages(id, async (client) => client.writeDongleImages?.(images, report));
        if (!alive.current) return;
        setNote({ ok: true, text: tx("Resimler alıcıya gönderildi. Alıcının ekranına bak.") });
        setStored(null);
        onSent();
      },
    );
  const read = (): Promise<void> =>
    work(
      { text: tx("Alıcıdaki resimler okunuyor"), done: 0 },
      (reason) => tx("Okunamadı: {0}", reason),
      async (step) => {
        const images = await dongleImages(id, async (client) => (await client.readDongleImages?.((done) => step({ text: tx("Alıcıdaki resimler okunuyor"), done }))) ?? []);
        if (!alive.current) return;
        setStored(
          images.map((x) => ({
            url: x.format === "rgb565" ? "" : keepUrl(new Blob([new Uint8Array(x.data)], { type: `image/${x.format}` })),
            text: `${x.format.toUpperCase()}, ${sizeText(x.data.length)}`,
          })),
        );
      },
    );
  const clear = (): Promise<void> =>
    work(
      { text: tx("Alıcıdaki resimler siliniyor"), done: 1 },
      (reason) => tx("Silinemedi: {0}", reason),
      async () => {
        await dongleImages(id, async (client) => client.clearDongleImages?.());
        if (!alive.current) return;
        setStored([]);
        setNote({ ok: true, text: tx("Alıcıdaki resimler silindi, kendi görüntüsüne döndü.") });
      },
    );
  const choose = (): void => input.current?.click();
  const zoomOut = now ? fitZoom(now.w, now.h, screen.width, screen.height) : 1;
  return (
    <Row label={tx("Ekran resmi")} help={tx("Fotoğraf veya GIF. İlk resim ana ekranda durur, diğerleri sırayla rastgele çıkar. En fazla {0} resim.", screen.slots)}>
      <div
        className="flex w-full flex-wrap items-start gap-6"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void add(e.dataTransfer.files);
        }}
      >
        <div>
          <Stage picture={now} screen={screen} onMove={edit} onChoose={choose} />
          {list.length > 0 && (
            <ul className="mt-3 flex gap-2">
              {list.map((p, i) => (
                <li key={p.key} className="relative">
                  <button
                    type="button"
                    aria-label={i ? tx("{0}. resmi düzenle", i + 1) : tx("Ana resmi düzenle")}
                    aria-pressed={p.key === now?.key}
                    className="block h-10 w-16 cursor-pointer overflow-hidden rounded border border-line aria-pressed:outline-2 aria-pressed:outline-teal"
                    onClick={() => setPicked(i)}
                  >
                    <img src={p.url} alt="" className="h-full w-full object-cover" />
                  </button>
                </li>
              ))}
              {list.length < screen.slots && (
                <li>
                  <button
                    type="button"
                    title={tx("Resim ekle")}
                    aria-label={tx("Resim ekle")}
                    className="grid h-10 w-16 cursor-pointer place-items-center rounded border border-dashed border-line text-dim hover:text-legend"
                    onClick={choose}
                  >
                    <ImagePlus size={17} />
                  </button>
                </li>
              )}
            </ul>
          )}
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            multiple
            hidden
            onChange={(e) => {
              void add([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
        </div>
        {now && (
          <div className="flex min-w-64 flex-1 flex-col gap-4">
            <p className="truncate">
              {now.file.name}, {sizeText(now.file.size)}
            </p>
            <Labelled label={tx("Yakınlık")}>
              <input type="range" aria-label={tx("Yakınlık")} className="min-w-0 max-w-60 flex-1" min={zoomOut} max={Math.max(3, zoomOut + 1)} step={0.01} value={now.crop.zoom} onChange={(e) => edit({ zoom: Number(e.target.value) })} />
            </Labelled>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="cap" onClick={() => edit({ zoom: 1, x: 0, y: 0 })}>
                {tx("Ekranı doldur")}
              </button>
              <button type="button" className="cap" onClick={() => edit({ zoom: zoomOut, x: 0, y: 0 })}>
                {tx("Tamamını sığdır")}
              </button>
              <button
                type="button"
                className="cap flex items-center gap-1.5"
                onClick={() => {
                  change(list.filter((x) => x.key !== now.key));
                  setPicked(0);
                }}
              >
                <Trash2 size={15} />
                {tx("Bu resmi çıkar")}
              </button>
            </div>
            <label className="flex items-center gap-3">
              <span className="w-20 text-dim">{tx("Boşluk rengi")}</span>
              <input type="color" value={now.crop.back} onChange={(e) => edit({ back: e.target.value })} />
            </label>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 pb-1">
        <button type="button" className="cap cap-main" disabled={!list.length || !!busy} onClick={() => void send()}>
          {tx("Alıcıya gönder")}
        </button>
        <button type="button" className="cap" disabled={!!busy} onClick={() => void read()}>
          {tx("Alıcıdaki resimleri göster")}
        </button>
        <button type="button" className="cap" disabled={!!busy} onClick={() => void clear()}>
          {tx("Alıcıdakileri sil")}
        </button>
      </div>
      {list.length > 0 && !busy && (
        <p className="text-[13px] text-dim">
          {tx("Gönderince alıcıdaki eski resimlerin yerine geçer.")}
          {!screen.fast && ` ${tx("Bu alıcı yavaş bağlantıda, GIF birkaç dakika sürebilir.")}`}
        </p>
      )}
      {busy && (
        <div role="status" className="w-full max-w-md">
          <p className="mb-1.5">{busy.text}</p>
          <div className="h-2 overflow-hidden rounded-full bg-cap">
            <div className="h-full bg-teal transition-[width] duration-200" style={{ width: `${Math.round(busy.done * 100)}%` }} />
          </div>
        </div>
      )}
      {note && (
        <p role="status" className={note.ok ? "text-teal" : "text-red"}>
          {note.text}
        </p>
      )}
      {stored && <StoredList list={stored} />}
    </Row>
  );
}
function StoredList({ list }: { list: readonly Stored[] }) {
  if (!list.length) return <p className="text-dim">{tx("Alıcıda senin yüklediğin resim yok.")}</p>;
  return (
    <ul className="flex flex-wrap gap-4">
      {list.map((x, i) => (
        <li key={i} className="text-[13px] text-dim">
          {x.url ? (
            <img src={x.url} alt={tx("Alıcıdaki {0}. resim", i + 1)} className="mb-1 h-20 rounded border border-line" />
          ) : (
            <span className="mb-1 grid h-20 w-36 place-items-center rounded border border-line">{tx("Önizlemesi yok")}</span>
          )}
          {x.text}
        </li>
      ))}
    </ul>
  );
}
/** Sürüklenen miktar, taşan kısmın payına çevrilir; taşma yoksa resim ortada kalır. */
const slide = (delta: number, free: number, from: number): number => (free < 1 ? 0 : Math.max(-1, Math.min(1, from + (delta * 2) / free)));
/** Alıcının ekranı, büyütülmüş: resim sürüklenerek yerleştirilir. */
function Stage({ picture, screen, onMove, onChoose }: { picture: Picture | undefined; screen: DongleScreen; onMove(crop: Partial<Crop>): void; onChoose(): void }) {
  const drag = useRef<{ x: number; y: number; crop: Crop } | null>(null);
  const width = PREVIEW_WIDTH;
  const height = Math.round((width * screen.height) / screen.width);
  const at = picture && place(picture.w, picture.h, width, height, picture.crop);
  const stop = (): void => {
    drag.current = null;
  };
  return (
    <div
      className={`relative touch-none overflow-hidden rounded-lg border border-line ${picture ? "cursor-grab active:cursor-grabbing" : ""}`}
      style={{ width, height, background: picture?.crop.back ?? "var(--field)" }}
      onPointerDown={(e) => {
        if (!picture) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, crop: picture.crop };
      }}
      onPointerMove={(e) => {
        const from = drag.current;
        if (from && at) onMove({ x: slide(e.clientX - from.x, Math.abs(at.w - width), from.crop.x), y: slide(e.clientY - from.y, Math.abs(at.h - height), from.crop.y) });
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      {picture && at ? (
        <img src={picture.url} alt={tx("Alıcı ekranının önizlemesi")} draggable={false} className="pointer-events-none absolute max-w-none" style={{ left: at.x, top: at.y, width: at.w, height: at.h }} />
      ) : (
        <button type="button" className="absolute inset-0 grid cursor-pointer place-items-center text-dim hover:text-legend" onClick={onChoose}>
          <span className="flex flex-col items-center gap-2">
            <ImagePlus size={28} />
            {tx("Resim seç veya buraya sürükle")}
          </span>
        </button>
      )}
    </div>
  );
}
