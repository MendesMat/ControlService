/**
 * Replaces `showModal` and `close` of `<dialog>`, which jsdom does not have. As the browser does,
 * closing gives the focus back to where it was, and Esc closes. It does not keep the focus inside
 * nor block what is behind: those are checked in a real browser.
 */
export function fakeDialog() {
  HTMLDialogElement.prototype.showModal = function () {
    const previous = document.activeElement as HTMLElement | null;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") this.close();
    };
    this.close = () => {
      this.removeEventListener("keydown", closeOnEscape);
      this.open = false;
      previous?.focus();
      this.dispatchEvent(new Event("close"));
    };
    this.addEventListener("keydown", closeOnEscape);
    this.open = true;
  };
}
