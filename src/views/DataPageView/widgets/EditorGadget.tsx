import { memo, useMemo } from "react";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { createLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { GadgetFrame } from "@/views/DataPageView/gadgets/GadgetFrame/GadgetFrame";
import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import {
  isFilterRenamed,
  isTypedChoice,
  makePageFilterChanges,
} from "@/views/DataPageView/page/filters/makePageFilterChanges";
import { useBlockFilterScope } from "@/views/DataPageView/page/filters/useBlockFilterScope/useBlockFilterScope";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetFrameProps } from "@/views/DataPageView/gadgets/GadgetFrame/GadgetFrame.types";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";

type Props = {
  block: DataPageDocument.GadgetBlock;
  /** Absent on a page that cannot be edited. */
  onChange?: (changes: GadgetBlockChanges, burst?: string) => void;
};
/**
 * How a block changes filters: the page's through the page, and its own
 * through itself. Nothing on a page that cannot be edited.
 */
function useEditorFilterChanges({
  block,
  onChange,
}: Readonly<Props>): Pick<GadgetFrameProps, "onChoose" | "onChangeFilter"> {
  const { editor } = useDataPageEditorSession();
  if (!onChange) {
    return {};
  }
  const ownFilters = block.ownFilters ?? [];
  const findOwn = (filterId: string) => {
    return ownFilters.find(({ id }) => {
      return id === filterId;
    });
  };
  const saveOwn = ({
    filter,
    isBurst,
  }: {
    filter: DataPageDocument.Filter;
    isBurst: boolean;
  }) => {
    onChange(
      {
        ownFilters: ownFilters.map((current) => {
          return current.id === filter.id ? filter : current;
        }),
      },
      isBurst ? "ownFilters" : undefined,
    );
  };
  return {
    onChoose: (filterId, test) => {
      const own = findOwn(filterId);
      if (own) {
        saveOwn({
          filter: FilterChoices.toDefaults(own, test),
          isBurst: isTypedChoice(own, test),
        });
      } else {
        makePageFilterChanges(editor).choose(filterId, test);
      }
    },
    onChangeFilter: (filter) => {
      if (findOwn(filter.id)) {
        saveOwn({ filter, isBurst: isFilterRenamed(ownFilters, filter) });
      } else {
        makePageFilterChanges(editor).change(filter);
      }
    },
  };
}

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
  const changes = useEditorFilterChanges({ block, onChange });
  return (
    <GadgetFrame
      block={block}
      data={data}
      mode="edit"
      scope={scope}
      isScopeLoading={isLoading}
      hasScopeFailed={hasFailed}
      retryScope={retry}
      filters={filters}
      choices={choices}
      onChange={onChange}
      {...changes}
    />
  );
});
