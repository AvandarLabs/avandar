import { match, P } from "ts-pattern";
import { DateRangeEditor } from "./DateRangeEditor";
import { TextEditor } from "./TextEditor";
import { ValueListEditor } from "./ValueListEditor";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

/** What the control for one filter's choice works with. */
export type FilterEditorProps = {
  filter: DataPageDocument.Filter;
  test: FilterTest | undefined;
  data: GadgetDataSource;
  onChoose: (test: FilterTest | undefined) => void;
  /** Closes the popover, when one choice is all there is to make. */
  onDone: () => void;
};

/** The control that suits the kind of filter. */
export function FilterEditor({
  filter,
  test,
  data,
  onChoose,
  onDone,
}: Readonly<FilterEditorProps>): ReactNode {
  return match(filter)
    .with({ mode: P.union("select_single", "select_multi") }, (select) => {
      return (
        <ValueListEditor
          filter={select}
          test={test}
          data={data}
          onChoose={(nextChoice) => {
            onChoose(nextChoice);
            if (select.mode === "select_single") {
              onDone();
            }
          }}
        />
      );
    })
    .with({ mode: "contains" }, () => {
      return <TextEditor test={test} onChoose={onChoose} />;
    })
    .with({ mode: "date_range" }, () => {
      return <DateRangeEditor test={test} onChoose={onChoose} />;
    })
    .exhaustive();
}
