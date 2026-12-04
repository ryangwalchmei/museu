import { useRef, type MouseEvent, type PointerEvent } from "react";

function isOutside(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false;
  const rect = event.currentTarget.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

export default function useDialogBackdrop(onClose: () => void, busy = false) {
  const startedOutside = useRef(false);
  return {
    onPointerDown(event: PointerEvent<HTMLDialogElement>) {
      startedOutside.current = !busy && isOutside(event);
    },
    onPointerCancel() {
      startedOutside.current = false;
    },
    onClick(event: MouseEvent<HTMLDialogElement>) {
      const shouldClose = startedOutside.current && !busy && isOutside(event);
      startedOutside.current = false;
      if (shouldClose) onClose();
    },
  };
}
