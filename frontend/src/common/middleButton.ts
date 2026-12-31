import type { MouseEvent } from "react";

const isMiddle = (event: MouseEvent) => event.button === 1;

/** The middle button opens one more tab, and does not start the scrolling of Windows. */
export function middleButton(open: () => void) {
  return {
    onMouseDown: (event: MouseEvent) =>
      isMiddle(event) && event.preventDefault(),
    onAuxClick: (event: MouseEvent) => {
      if (!isMiddle(event)) return;
      event.preventDefault();
      open();
    },
  };
}
