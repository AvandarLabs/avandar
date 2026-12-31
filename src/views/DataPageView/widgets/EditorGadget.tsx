import { memo, useMemo } from "react";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { createLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { GadgetFrame } from "@/views/DataPageView/gadgets/GadgetFrame/GadgetFrame";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";

type Props = {
  block: DataPageDocument.GadgetBlock;
  onChange: (changes: GadgetBlockChanges, burst?: string) => void;
};
/** Keeps another block's changes from redrawing this gadget. */
export const EditorGadget = memo(function EditorGadget({
  block,
  onChange,
}: Readonly<Props>) {
  const workspace = useCurrentWorkspace();
  const data = useMemo(() => {
    return createLiveGadgetDataSource({ workspaceId: workspace.id });
  }, [workspace.id]);
  return (
    <GadgetFrame
      block={block}
      data={data}
      mode="edit"
      scope={BlockFilterScope.empty}
      onChange={onChange}
    />
  );
});
