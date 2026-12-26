interface Rn { _malloc(n: number): number; _rnnoise_create(model?: number): number; _rnnoise_process_frame(state: number, out: number, input: number): number; _rnnoise_destroy(state: number): void; HEAPF32: Float32Array; ready: Promise<Rn> }
declare const make: (options?: object) => Rn; export default make;
