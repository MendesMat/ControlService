import { beforeEach } from "vitest";
import { fakeDialog } from "./fakeDialog";

fakeDialog();

// The address stays from one test to the next, and the system opens the screen it names.
beforeEach(() => history.replaceState(null, "", "/"));
