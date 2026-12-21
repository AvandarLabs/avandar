import { useEffect } from "react";
import {
  createTestHeadingBlock,
  setCurrentPuckMockData,
} from "./PuckMock.helpers";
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

function _makeRenamedData(options: {
  data: PuckMockData;
  title: string;
}): PuckMockData {
  const { data, title } = options;
  return {
    ...data,
    root: { ...data.root, props: { ...data.root.props, title } },
  };
}

function useMountEcho(options: {
  data: PuckMockData;
  onChange: (nextData: PuckMockData) => void;
}): void {
  const { data, onChange } = options;
  useEffect(() => {
    onChange({
      ...data,
      content: [...data.content],
      root: { ...data.root, props: { ...data.root.props } },
    });
    // oxlint-disable-next-line react/exhaustive-deps -- mount-only echo
  }, []);
}

/** Lightweight Puck stand-in for DashboardEditorView unit tests. */
export function PuckMock({ data, onChange, overrides }: Props): ReactElement {
  setCurrentPuckMockData(data);
  useMountEcho({ data, onChange });

  const apply = (nextData: PuckMockData) => {
    setCurrentPuckMockData(nextData);
    onChange(nextData);
  };

  const onAdd = () => {
    apply({ ...data, content: [...data.content, createTestHeadingBlock()] });
  };
  const onRename = () => {
    apply(_makeRenamedData({ data, title: "Solicitudes Fundacion Oli" }));
  };
  const onClear = () => {
    apply(_makeRenamedData({ data, title: "" }));
  };

  return (
    <div data-testid="puck-mock">
      <div data-testid="puck-header-actions">
        {overrides?.headerActions?.()}
      </div>
      <button data-testid="puck-add-component" type="button" onClick={onAdd}>
        Add Component
      </button>
      <button data-testid="puck-rename-title" type="button" onClick={onRename}>
        Rename Title
      </button>
      <button data-testid="puck-clear-title" type="button" onClick={onClear}>
        Clear Title
      </button>
      <div data-testid="puck-content-count">{String(data.content.length)}</div>
    </div>
  );
}
