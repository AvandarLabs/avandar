import { plural } from "@lingui/core/macro";
import { useId } from "react";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { UnmatchedValuesTable } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/UnmatchedValuesTable";
import type { AddedCodeConflict } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import type { UnmatchedRow } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/buildUnmatchedRows";
import type { ApplyFlow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ReactNode } from "react";

type Props = {
  title: ReactNode;
  rows: readonly UnmatchedRow[];
  flow: ApplyFlow;
  canEditDictionaries: boolean;
  addedCodeConflicts: readonly AddedCodeConflict[];
};

/**
 * One section of values, a region named by its heading, so a screen
 * reader can jump between the two lists.
 */
export function UnmatchedValuesSection(props: Readonly<Props>): ReactNode {
  const headingId = useId();
  if (props.rows.length === 0) {
    return null;
  }
  const countText = plural(props.rows.length, {
    one: "# value",
    other: "# values",
  });
  return (
    <div role="region" aria-labelledby={headingId}>
      <AppViewSection
        title={<span id={headingId}>{props.title}</span>}
        meta={countText}
      >
        <UnmatchedValuesTable
          rows={props.rows}
          resolutions={props.flow.state.resolutions}
          canEditDictionaries={props.canEditDictionaries}
          addedCodeConflicts={props.addedCodeConflicts}
          dispatch={props.flow.dispatch}
        />
      </AppViewSection>
    </div>
  );
}
