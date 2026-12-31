import { Puck } from "@puckeditor/core";
import { useLayoutEffect, useRef } from "react";
import { DATA_PAGE_EDITOR_INITIAL_PUCK_UI } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView.constants";
import editorCss from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView.module.css";
import { useFullWidthCanvasViewport } from "@/views/DataPagesApp/DataPageEditorView/useFullWidthCanvasViewport/useFullWidthCanvasViewport";
import { EditorActions } from "./EditorActions/EditorActions";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaPageData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type { useDataPagePuckConfig } from "@/views/DataPagesApp/DataPageEditorView/useDataPagePuckConfig/useDataPagePuckConfig";
import type { ReactNode } from "react";

type Props = {
  config: ReturnType<typeof useDataPagePuckConfig>;
  data: AvaPageData;
  dataPageId: DataPage.Id;
  height: number;
};

/**
 * The compact Puck editor surface, with the product's exact
 * save/share/view/delete header actions.
 */
export function Editor({
  config,
  data,
  dataPageId,
  height,
}: Readonly<Props>): ReactNode {
  const { onAction, PuckOverride } = useFullWidthCanvasViewport();
  const rootRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(function markEditorViewButtonVideoTarget() {
    [...(rootRef.current?.querySelectorAll("button") ?? [])]
      .find((button) => {
        return button.textContent?.trim() === "View";
      })
      ?.setAttribute("data-video-target", "dashboard-view");
  });
  return (
    <div
      ref={rootRef}
      className={editorCss.compactDataPageEditor}
      style={{ height }}
    >
      <Puck
        config={config}
        data={data}
        height={`${height}px`}
        ui={DATA_PAGE_EDITOR_INITIAL_PUCK_UI}
        iframe={{ enabled: false }}
        onAction={onAction}
        overrides={{
          puck: PuckOverride,
          headerActions: () => {
            return <EditorActions dataPageId={dataPageId} />;
          },
        }}
      />
    </div>
  );
}
