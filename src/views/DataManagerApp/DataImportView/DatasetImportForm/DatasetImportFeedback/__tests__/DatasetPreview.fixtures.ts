import { createElement } from "react";
import type { ReactElement } from "react";

/** Creates a lightweight React stub rendering a div with the given test id. */
export function createTestIdStub(testId: string): () => ReactElement {
  return () => {
    return createElement("div", { "data-testid": testId });
  };
}
