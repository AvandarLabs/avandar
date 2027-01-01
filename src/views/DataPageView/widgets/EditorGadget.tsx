import { memo, useMemo } from "react";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { useLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/useLiveGadgetDataSource";
import { GadgetFrame } from "@/views/DataPageView/gadgets/GadgetFrame/GadgetFrame";
import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import { PageFilterChanges } from "@/views/DataPageView/page/filters/PageFilterChanges";
import { useBlockFilterScope } from "@/views/DataPageView/page/filters/useBlockFilterScope/useBlockFilterScope";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetFrameProps } from "@/views/DataPageView/gadgets/GadgetFrame/GadgetFrame.types";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";

type Props = {
  block: DataPageDocument.GadgetBlock;
  /** Absent on a page that cannot be edited. */
  onChange?: (changes: GadgetBlockChanges, burst?: string) => void;
};
/** Saves one of a block's own filters through the block. */
function _saveOwnFilter({
  block,
  onChange,
  filter,
  isBurst,
}: {
  block: DataPageDocument.GadgetBlock;
  onChange: NonNullable<Props["onChange"]>;
  filter: DataPageDocument.Filter;
  isBurst: boolean;
}): void {
  const ownFilters = (block.ownFilters ?? []).map((current) => {
    return current.id === filter.id ? filter : current;
  });
  onChange({ ownFilters }, isBurst ? "ownFilters" : undefined);
}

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
  return {
    onChoose: (filterId, test) => {
      const own = findOwn(filterId);
      if (own) {
        _saveOwnFilter({
          block,
          onChange,
          filter: FilterChoices.toDefaults(own, test),
          isBurst: PageFilterChanges.isTypedChoice(own, test),
        });
      } else {
        PageFilterChanges.forEditor(editor).choose(filterId, test);
      }
    },
    onChangeFilter: (filter) => {
      if (findOwn(filter.id)) {
        const isBurst = PageFilterChanges.isFilterRenamed(ownFilters, filter);
        _saveOwnFilter({ block, onChange, filter, isBurst });
      } else {
        PageFilterChanges.forEditor(editor).change(filter);
      }
    },
  };
}

/** Keeps another block's changes from redrawing this gadget. */
export const EditorGadget = memo(function EditorGadget({
  block,
  onChange,
}: Readonly<Props>) {
  const data = useLiveGadgetDataSource();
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
