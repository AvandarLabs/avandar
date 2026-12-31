import { memo, useMemo } from "react";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { createLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { GadgetFrame } from "@/views/DataPageView/gadgets/GadgetFrame/GadgetFrame";
import { useDataPageAttribute } from "@/views/DataPageView/page/DataPageEditorSession";
import { useBlockFilterScope } from "@/views/DataPageView/page/filters/useBlockFilterScope/useBlockFilterScope";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";

type Props = {
  block: DataPageDocument.GadgetBlock;
  /** Absent on a page that cannot be edited. */
  onChange?: (changes: GadgetBlockChanges, burst?: string) => void;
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
  const filters = useDataPageAttribute("filters");
  const choices = useMemo(() => {
    return FilterChoices.fromDefaults([
      ...filters,
      ...(block.ownFilters ?? []),
    ]);
  }, [filters, block.ownFilters]);
  const { scope, isLoading, hasFailed, retry } = useBlockFilterScope({
    block,
    data,
    filters,
    choices,
  });
  return (
    <GadgetFrame
      block={block}
      data={data}
      mode="edit"
      scope={scope}
      isScopeLoading={isLoading}
      hasScopeFailed={hasFailed}
      retryScope={retry}
      onChange={onChange}
    />
  );
});
