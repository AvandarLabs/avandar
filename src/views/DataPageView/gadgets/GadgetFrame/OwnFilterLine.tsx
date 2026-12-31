import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { OwnFilterChips } from "./OwnFilterChips";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  GadgetFrameProps,
  "data" | "choices" | "onChange" | "onChoose" | "onChangeFilter"
> &
  Pick<
    ComponentProps<typeof OwnFilterChips>,
    "addedFilterId" | "onAddedClose" | "saidChoices"
  > & {
    ownFilters: readonly DataPageDocument.Filter[];
    isAuthor: boolean;
  };

/** A block's own chips, which its author can also change and remove. */
export function OwnFilterLine({
  ownFilters,
  isAuthor,
  choices,
  onChange,
  onChangeFilter,
  ...chipsProps
}: Readonly<Props>): ReactNode {
  const editing =
    isAuthor && onChange && onChangeFilter
      ? {
          onChange: onChangeFilter,
          onRemove: (filterId: string) => {
            const rest = ownFilters.filter(({ id }) => {
              return id !== filterId;
            });
            onChange({ ownFilters: rest.length > 0 ? rest : undefined });
          },
        }
      : undefined;
  return (
    <OwnFilterChips
      {...chipsProps}
      filters={ownFilters}
      choices={choices ?? FilterChoices.fromDefaults(ownFilters)}
      editing={editing}
    />
  );
}
