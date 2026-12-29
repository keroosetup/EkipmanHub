/** Mikrofon sesi 10 ms'lik parçalar halinde incelenir (48 kHz). */
export const FRAME = 480;
/** Konuşma yokken mikrofon bu kadar kısılır (dB). */
export const CUT = 24;
const TALK = 0.6;
const HITS_TO_OPEN = 2;
const QUIET_TO_CLOSE = 70;
const SETTLE = 12;
/** Konuşma olasılığından mikrofonun açık kalıp kalmayacağına karar verir. Her çağrı 10 ms ses içindir. */
export class TalkGate {
  open = true;
  private hits = 0;
  private quiet = 0;
  private wait = 0;
  /** true: durum değişti. */
  feed(speech: number): boolean {
    if (this.wait > 0) {
      this.wait--;
      return false;
    }
    if (speech > TALK) {
      this.hits++;
      this.quiet = 0;
    } else {
      this.hits = 0;
      this.quiet++;
    }
    if (!this.open && this.hits >= HITS_TO_OPEN) {
      this.open = true;
      return true;
    }
    // Cümle aralarında kapanmasın; kısma anındaki ses sıçraması konuşma sanılmasın.
    if (this.open && this.quiet >= QUIET_TO_CLOSE) {
      this.open = false;
      this.hits = 0;
      this.wait = SETTLE;
      return true;
    }
    return false;
  }
}
