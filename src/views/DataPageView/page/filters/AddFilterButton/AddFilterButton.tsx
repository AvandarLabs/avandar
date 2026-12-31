import { useLingui } from "@lingui/react/macro";
import { useMergedRef } from "@mantine/hooks";
import { useRef } from "react";
import { FilterPopoverShell } from "@/views/DataPageView/page/filters/FilterEditors/FilterPopoverShell";
import { useRoomierSide } from "@/views/DataPageView/page/filters/useRoomierSide/useRoomierSide";
import { AddFilterTrigger } from "./AddFilterTrigger";
import { FieldPicker } from "./FieldPicker/FieldPicker";
import { useAddFieldFilter } from "./useAddFieldFilter";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetSources } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode, Ref } from "react";

type Props = {
  ref?: Ref<HTMLButtonElement>;
  data: GadgetDataSource;
  getSources: () => GadgetSources;
  onAdd: (filter: DataPageDocument.Filter) => void;
  /** The filter is one block's own, added from inside its settings. */
  isForBlock?: boolean;
};

/** The button the list opens from, and the side of it the list opens on. */
function _useTriggerPlacement({
  ref,
  isMeasured,
}: {
  ref: Ref<HTMLButtonElement> | undefined;
  isMeasured: boolean;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const buttonRef = useMergedRef(ref, button);
  const side = useRoomierSide({ target: button, isOpen: isMeasured });
  return { button, buttonRef, side };
}

/**
 * "Add page filter", or "Only for this block", which asks for the field to
 * filter by.
 */
export function AddFilterButton({
  ref,
  data,
  getSources,
  onAdd,
  isForBlock = false,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { isOpen, changeOpen, pick } = useAddFieldFilter({ data, onAdd });
  // A block can be anywhere in the window, unlike the page's filters.
  const { button, buttonRef, side } = _useTriggerPlacement({
    ref,
    isMeasured: isOpen && isForBlock,
  });
  const heading = isForBlock ? t`Filter this block by` : t`Filter this page by`;

  return (
    <FilterPopoverShell
      isOpen={isOpen}
      onOpenChange={changeOpen}
      onEscape={() => {
        changeOpen(false);
        button.current?.focus();
      }}
      label={heading}
      withinPortal={!isForBlock}
      position={`${side}-start`}
      target={
        <AddFilterTrigger
          ref={buttonRef}
          isForBlock={isForBlock}
          onClick={() => {
            changeOpen(!isOpen);
          }}
        />
      }
    >
      <FieldPicker
        heading={heading}
        data={data}
        sources={getSources()}
        onPick={pick}
      />
    </FilterPopoverShell>
  );
}
