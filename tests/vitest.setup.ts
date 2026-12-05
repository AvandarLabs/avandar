import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { setupVitestDomGlobals } from "./setupVitestDomGlobals";

setupVitestDomGlobals();

afterEach(() => {
  cleanup();
});
