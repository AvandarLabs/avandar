import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { useMergedRef } from "@mantine/hooks";
import { IconPlus } from "@tabler/icons-react";
import { useRef, useState } from "react";
import { uuid } from "$/lib/uuid";
import { DataPageFilters } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { FilterPopoverShell } from "@/views/DataPageView/page/filters/FilterEditors/FilterPopoverShell";
import { getRoomierSide } from "@/views/DataPageView/page/filters/getRoomierSide/getRoomierSide";
import { Logger } from "@/utils/Logger";
import { FieldPicker } from "./FieldPicker";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterableField } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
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

/**
 * How many different values a text field has, as far as choosing its kind of
 * filter needs. Undefined for other fields and when it cannot be read.
 */
async function _countValues({
  field,
  data,
}: Readonly<{
  field: FilterableField;
  data: GadgetDataSource;
}>): Promise<number | undefined> {
  if (!AvaDataType.isText(field.dataType)) {
    return undefined;
  }
  try {
    const { values, hasMore } = await data.getFieldValues({
      targets: [field.target],
      limit: DataPageFilters.MAX_LISTED_VALUES,
    });
    return hasMore ? DataPageFilters.MAX_LISTED_VALUES + 1 : values.length;
  } catch (error) {
    // The list of values then says it could not load, and offers a retry.
    Logger.error(error, { devMsg: "Counting a field's values failed" });
    return undefined;
  }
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
  const [isOpen, setIsOpen] = useState(false);
  const [side, setSide] = useState<"bottom" | "top">("bottom");
  const button = useRef<HTMLButtonElement>(null);
  const buttonRef = useMergedRef(ref, button);
  // Names the field being added, until it is added or the list is closed.
  const pending = useRef<symbol>(undefined);

  const changeOpen = (next: boolean) => {
    if (!next) {
      pending.current = undefined;
    } else if (isForBlock && button.current) {
      // A block can be anywhere in the window, unlike the page's filters.
      setSide(getRoomierSide(button.current));
    }
    setIsOpen(next);
  };
  const add = async (field: FilterableField) => {
    if (pending.current) {
      return;
    }
    const ticket = Symbol();
    pending.current = ticket;
    const distinctCount = await _countValues({ field, data });
    if (pending.current !== ticket) {
      return;
    }
    changeOpen(false);
    onAdd(DataPageFilters.makeForField({ id: uuid(), field, distinctCount }));
  };

  const heading = isForBlock
    ? t`Filter this block by`
    : t`Filter this page by`;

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
        <Button
          ref={buttonRef}
          variant="subtle"
          size="sm"
          leftSection={<IconPlus size={14} aria-hidden />}
          onClick={() => {
            changeOpen(!isOpen);
          }}
        >
          {isForBlock ? (
            <Trans>Only for this block</Trans>
          ) : (
            <Trans>Add page filter</Trans>
          )}
        </Button>
      }
    >
      <FieldPicker
        heading={heading}
        data={data}
        sources={getSources()}
        onPick={(field) => {
          void add(field);
        }}
      />
    </FilterPopoverShell>
  );
}
