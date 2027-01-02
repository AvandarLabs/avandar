import { useEffect } from "react";
import { createTestHeadingBlock, puckState } from "./PuckMock.helpers";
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

/** Lightweight Puck stand-in for DashboardEditorView unit tests. */
export function PuckMock({ data, onChange, overrides }: Props): ReactElement {
  puckState.appState.data = data;
  useEffect(function echoLoadedData() {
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
      <div data-testid="puck-header-actions">
        {overrides?.headerActions?.()}
      </div>
      <button
        data-testid="puck-add-component"
        type="button"
        onClick={() => {
          onChange({
            ...data,
            content: [...data.content, createTestHeadingBlock()],
          });
        }}
      >
        Add Component
      </button>
      <div data-testid="puck-content-count">{String(data.content.length)}</div>
    </div>
  );
}
