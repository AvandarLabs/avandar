/** A filter bar that keeps its own filters and choices, for its tests. */
import { useState } from "react";
import { render } from "@/test-utils";
import { FilterBar } from "@/views/DataPageView/page/filters/FilterBar/FilterBar";
import { COUNTY, FilterBarTestWrapper, props } from "./FilterBar.fixtures";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ComponentProps, ReactNode } from "react";

type Props = Partial<ComponentProps<typeof FilterBar>> & {
  initialFilters?: DataPageDocument.Filter[];
  initialChoices?: ComponentProps<typeof FilterBar>["choices"];
};

/** The page's filters, and the ways its author can change which there are. */
function _useFilters(initialFilters: DataPageDocument.Filter[]) {
  const [filters, setFilters] = useState(initialFilters);
  return {
    filters,
    editing: {
      ...props.editing!,
      onAdd: (filter: DataPageDocument.Filter) => {
        setFilters((current) => {
          return [...current, filter];
        });
      },
      onRemove: (filterId: string) => {
        setFilters((current) => {
          return current.filter(({ id }) => {
            return id !== filterId;
          });
        });
      },
    },
  };
}

/** A bar whose filters and choices change as the page's would. */
function StatefulBar({
  initialFilters = [COUNTY],
  initialChoices = {},
  ...overrides
}: Props): ReactNode {
  const { filters, editing } = _useFilters(initialFilters);
  const [choices, setChoices] = useState(initialChoices);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setChoices(initialChoices);
        }}
      >
        Undo
      </button>
      <FilterBar
        {...props}
        {...overrides}
        filters={filters}
        choices={choices}
        onChoose={(filterId, test) => {
          setChoices((current) => {
            const { [filterId]: _previous, ...others } = current;
            return test ? { ...others, [filterId]: test } : others;
          });
        }}
        reset={
          Object.keys(choices).length > 0
            ? {
                label: "clear",
                onReset: () => {
                  setChoices({});
                },
              }
            : undefined
        }
        editing={editing}
      />
    </>
  );
}

/** Renders a bar that keeps its own filters and choices. */
export function renderStatefulBar(options: Props = {}) {
  return render(<StatefulBar {...options} />, {
    wrapper: FilterBarTestWrapper,
  });
}
