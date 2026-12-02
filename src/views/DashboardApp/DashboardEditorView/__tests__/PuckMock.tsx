import { useEffect } from "react";
import type { ReactElement } from "react";

type PuckMockData = {
  content: unknown[];
  root: { props: Record<string, unknown> };
};

type Props = {
  data: PuckMockData;
  onChange: (nextData: PuckMockData) => void;
  overrides?: { headerActions?: () => ReactElement };
};

function _createTestHeadingBlock() {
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

/** Lightweight Puck stand-in for DashboardEditorView unit tests. */
export function PuckMock({ data, onChange, overrides }: Props): ReactElement {
  useEffect(() => {
    onChange({
      ...data,
      content: [...data.content],
      root: { ...data.root, props: { ...data.root.props } },
    });
    // Puck's load resolve fires once after mount, not on every data identity
    // change. Matching that keeps this mock from looping.
    // oxlint-disable-next-line react/exhaustive-deps -- mount-only echo
  }, []);

  return (
    <div data-testid="puck-mock">
      <div data-testid="puck-header-actions">{overrides?.headerActions?.()}</div>
      <button
        data-testid="puck-add-component"
        type="button"
        onClick={() => {
          onChange({
            ...data,
            content: [...data.content, _createTestHeadingBlock()],
          });
        }}
      >
        Add Component
      </button>
      <div data-testid="puck-content-count">{String(data.content.length)}</div>
    </div>
  );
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
