import { useRef, useState } from "react";
import { uuid } from "$/lib/uuid";
import { DataPageFilters } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { Logger } from "@/utils/Logger";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterableField } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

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
 * The list of fields to add a filter for: whether it is open, and adding the
 * filter for the field picked from it, which closes it.
 */
export function useAddFieldFilter({
  data,
  onAdd,
}: Readonly<{
  data: GadgetDataSource;
  onAdd: (filter: DataPageDocument.Filter) => void;
}>): {
  isOpen: boolean;
  changeOpen: (shouldOpen: boolean) => void;
  pick: (field: FilterableField) => void;
} {
  const [isOpen, setIsOpen] = useState(false);
  // Names the field being added, until it is added or the list is closed.
  const pending = useRef<symbol>(undefined);
  const changeOpen = (shouldOpen: boolean) => {
    if (!shouldOpen) {
      pending.current = undefined;
    }
    setIsOpen(shouldOpen);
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
  return {
    isOpen,
    changeOpen,
    pick: (field) => {
      void add(field);
    },
  };
}
