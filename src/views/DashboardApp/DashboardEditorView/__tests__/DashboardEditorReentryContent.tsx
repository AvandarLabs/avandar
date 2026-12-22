import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEditorViewState } from "@/views/DashboardApp/DashboardEditorView/DashboardEditorView";
import type { ReactElement } from "react";

type Props = { state: DashboardEditorViewState };
type EditOptions = { state: DashboardEditorViewState; data: AvaPageData };

function _appendHeading(options: EditOptions): void {
  const { state, data } = options;
  state.dispatch.updateEditorData({
    ...data,
    content: [
      ...data.content,
      {
        type: "HeadingBlock",
        props: {
          id: `block-${String.fromCharCode(65 + data.content.length)}`,
          text: "A",
          level: 2,
          align: "left",
        },
      },
    ],
  });
}

function _renameDashboard(options: EditOptions & { title: string }): void {
  const { state, data } = options;
  const props = data.root.props;
  if (!props) {
    throw new Error("The editor test requires dashboard root props");
  }
  state.dispatch.updateEditorData({
    ...data,
    root: { ...data.root, props: { ...props, title: options.title } },
  });
}

function _getActions({ state, data }: EditOptions): ReadonlyArray<{
  name: string;
  onClick: () => void;
}> {
  return [
    {
      name: "Add block",
      onClick: () => {
        _appendHeading({ state, data });
      },
    },
    {
      name: "Rename",
      onClick: () => {
        _renameDashboard({ state, data, title: "Editor title" });
      },
    },
    {
      name: "Restore title",
      onClick: () => {
        _renameDashboard({ state, data, title: "Initial" });
      },
    },
    {
      name: "Save",
      onClick: () => {
        state.onSave(data);
      },
    },
  ];
}

/**
 * Provides draft controls and visible state to `DashboardEditorView` in the
 * reentry suites.
 */
export function DashboardEditorReentryContent({ state }: Props): ReactElement {
  const data = state.editorData ?? state.initialEditorData;
  return (
    <div>
      <div data-testid="content-count">{data.content.length}</div>
      <div data-testid="title">{data.root.props?.title}</div>
      <div data-testid="unsaved">{String(state.hasUnsavedChanges)}</div>
      {_getActions({ state, data }).map(({ name, onClick }) => {
        return (
          <button key={name} type="button" onClick={onClick}>
            {name}
          </button>
        );
      })}
    </div>
  );
}
