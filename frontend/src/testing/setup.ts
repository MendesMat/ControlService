import { beforeEach } from "vitest";
import { fakeDialog } from "./fakeDialog";

fakeDialog();

// jsdom does not lay out the page, so it does not scroll it either.
window.scrollTo = () => {};

// The address stays from one test to the next, and the system opens the screen it names.
beforeEach(() => history.replaceState(null, "", "/"));
