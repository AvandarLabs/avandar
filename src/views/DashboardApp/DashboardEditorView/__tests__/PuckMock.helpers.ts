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

/** The Puck data made available to toolbar hooks. */
export const puckState = {
  /** Current Puck editor application state for toolbar hooks. */
  appState: {
    data: {
      content: [] as unknown[],
      root: { props: {} as Record<string, unknown> },
    },
  },
};

/** Stub for Puck's `createUsePuck` factory in editor unit tests. */
export function createUsePuckMock<T = unknown>(): (
  selector?: (state: unknown) => T,
) => T {
  const state = puckState;
  return (selector?: (stateArg: unknown) => T): T => {
    return (selector ? selector(state) : state) as T;
  };
}
