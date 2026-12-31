/** Pure test helpers and Puck hook stub for DashboardEditorView unit tests. */

/** Shape of the sample HeadingBlock inserted by `PuckMock`. */
export type TestHeadingBlock = {
  type: "HeadingBlock";
  props: {
    id: string;
    align: "left";
    level: number;
    text: string;
  };
};

/** Editor document that `PuckMock` edits and the `usePuck` stub reads. */
export type PuckMockData = {
  content: unknown[];
  root: { props: Record<string, unknown> };
};

let currentPuckMockData: PuckMockData = {
  content: [],
  root: { props: {} },
};

/** Sets the current Puck mock store data read by `usePuck` selectors. */
export function setCurrentPuckMockData(data: PuckMockData): void {
  currentPuckMockData = data;
}

/** Resets the Puck mock store data between unit tests. */
export function resetCurrentPuckMockData(): void {
  currentPuckMockData = { content: [], root: { props: {} } };
}

/** Builds a test HeadingBlock payload inserted when adding a component. */
export function createTestHeadingBlock(): TestHeadingBlock {
  return {
    type: "HeadingBlock",
    props: {
      id: "test-component-1",
      align: "left",
      level: 2,
      text: "Added by test",
    },
  };
}

/** Stub for Puck's `createUsePuck` factory in editor unit tests. */
export function createUsePuckMock<T = unknown>(): (
  selector?: (state: unknown) => T,
) => T {
  return (selector?: (stateArg: unknown) => T): T => {
    const state = { appState: { data: currentPuckMockData } };
    return (selector ? selector(state) : state) as T;
  };
}
