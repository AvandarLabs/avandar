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

/** Stub for Puck's `createUsePuck` factory in editor unit tests. */
export function createUsePuckMock<T = unknown>(): (
  selector?: (state: unknown) => T,
) => T {
  const state = { appState: { data: { content: [], root: { props: {} } } } };
  return (selector?: (stateArg: unknown) => T): T => {
    return (selector ? selector(state) : (state as unknown as T)) as T;
  };
}
