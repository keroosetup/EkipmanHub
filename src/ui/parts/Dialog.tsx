import { useLayoutEffect, useRef, type ReactNode } from "react";
import { tx } from "../../shared/i18n";
import { openOverlay } from "../../state/hub";

interface Props {
  title: string;
  close(): void;
  /** tall: içi kayan, sabit yükseklikte büyük pencere. */
  tall?: boolean;
  children: ReactNode;
}
/** Bütün pencereler buradan açılır: Esc ve dışına tıklama kapatır, açıkken üretici sayfası gizlenir. */
export function Dialog({ title, close, tall, children }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (element && !element.open) element.showModal();
    const release = openOverlay();
    return () => {
      release();
      // Kapanırken odak, pencereyi açan düğmeye geri döner.
      if (element?.open) element.close();
    };
  }, []);
  const size = tall ? "h-[80vh] w-[860px]" : "max-h-[86vh] w-[720px] overflow-y-auto";
  return (
    <dialog
      ref={box}
      onClose={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className={`m-auto max-w-[92vw] rounded-xl border border-line bg-desk p-0 text-legend backdrop:bg-black/60 ${size}`}
    >
      <div className={tall ? "flex h-full flex-col p-6" : "p-6"}>
        <div className="mb-4 flex items-center gap-4">
          <h2 className="flex-1 text-xl font-semibold">{title}</h2>
          <button type="button" className="cap" onClick={close}>
            {tx("Kapat")}
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
