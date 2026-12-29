import type { PhotoModels } from "../shared/api";

/** Ekran ile fotoğraf işçisi arasındaki konuşma. */
export type ToWorker =
  /** Bu işçi zor fotoğrafları ayrıntılı modelle arkada düzeltir. */
  | { type: "fine" }
  | { type: "models"; models: PhotoModels | null }
  | { type: "photo"; id: number; raw: string; audio: boolean }
  /** Denenecek başka fotoğraf kalmadı: eldekilerden en iyisi seçilir. */
  | { type: "end"; id: number; audio: boolean };
export type FromWorker =
  | { type: "need-models" }
  /** Bu fotoğraf tek başına yeterince temiz değil; sıradaki isteniyor. */
  | { type: "next"; id: number }
  /** hard: fotoğrafın zemini düz değil; ayrıntılı model daha iyisini çıkarabilir. */
  | { type: "done"; id: number; data: string | null; hard: boolean };
