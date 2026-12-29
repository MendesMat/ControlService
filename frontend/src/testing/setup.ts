import { beforeEach } from "vitest";

// The address stays from one test to the next, and the system opens the screen it names.
beforeEach(() => history.replaceState(null, "", "/"));
