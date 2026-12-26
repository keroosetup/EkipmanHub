import { tx } from "./dil";
/** Kulaklık ses modları. Ayrıntılı ekolayzerdeki hazır ayarlardan bağımsız, tek tıkla uygulanır. */
export const MODES: { id: string; name: string; help: string; gains: number[] }[] = [
  { id: "off", name: tx("Kapalı"), help: tx("Sese dokunmaz, kulaklığın kendi sesi."), gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: "game", name: tx("Oyun"), help: tx("Bası kısar, ayak sesi ve şarjör gibi ince sesleri öne çıkarır."), gains: [-6, -5, -3, -1, 0, 1, 4, 5, 2, 0] },
  { id: "film", name: tx("Film"), help: tx("Patlamalara derinlik verir, konuşmaları belirginleştirir."), gains: [5, 4, 2, 0, 1, 2, 3, 2, 1, 1] },
  { id: "music", name: tx("Müzik"), help: tx("Bas ve tizi dengeli biçimde canlandırır."), gains: [3, 2, 1, 0, -1, 0, 1, 2, 3, 3] },
];
type Saved = Record<string, { gains: number[] }>;
const load = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") as T; } catch { return d; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* depolama yok */ } };
export const savedEq = (): Saved => load<Saved>("uph.eq", {});
export const saveEq = (id: string, gains: number[]) => save("uph.eq", { ...savedEq(), [id]: { gains } });
/** Konuşmadığında kısılacak mikrofonun Windows'taki adı. */
export const savedGate = (): string | null => load<string | null>("uph.gate", null);
export const saveGate = (name: string | null) => save("uph.gate", name);
/** "Mikrofon (USB Audio) (0951:16ed)" → Windows'taki ad. */
export const plainLabel = (label: string): string => label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, "").trim();
