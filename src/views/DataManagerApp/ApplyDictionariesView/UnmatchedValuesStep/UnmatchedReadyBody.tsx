import { Trans, useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { IconCircleCheck } from "@tabler/icons-react";
import { AppSlateEmptyState } from "@/components/AppSlateEmptyState/AppSlateEmptyState";
import { findAddedCodeConflicts } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import { buildUnmatchedRows } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/buildUnmatchedRows";
import { UnmatchedValuesSection } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/UnmatchedValuesSection";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { AddedCodeConflict } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { ApplyFlow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ReactNode } from "react";

type Props = {
  columns: readonly DatasetColumn.T[];
  flow: ApplyFlow;
  lookups: ApplyLookups;
  canEditDictionaries: boolean;
};

/**
 * The step's rows, and every Add to list resolution whose code another adds
 * to the same list with another label.
 */
function _buildRowsAndConflicts(props: Readonly<Props>): {
  rows: ReturnType<typeof buildUnmatchedRows>;
  addedCodeConflicts: AddedCodeConflict[];
} {
  const { unmatched } = props.flow;
  const { picks, resolutions } = props.flow.state;
  const unmatchedByColumnId =
    unmatched.status === "ready" ? unmatched.result : new Map();
  return {
    rows: buildUnmatchedRows({
      columns: props.columns,
      picks,
      resolutions,
      codeLists: props.lookups.codeLists,
      unmatchedByColumnId,
    }),
    addedCodeConflicts: findAddedCodeConflicts({
      picks,
      resolutions,
      unmatchedByColumnId,
    }),
  };
}

/** Displays converted and reference unmatched sections, or an empty state. */
export function UnmatchedReadyBody(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { rows, addedCodeConflicts } = _buildRowsAndConflicts(props);
  if (rows.converted.length === 0 && rows.reference.length === 0) {
    return (
      <AppSlateEmptyState
        icon={<IconCircleCheck size={32} stroke={1.5} aria-hidden />}
        title={t`Nothing is unmatched`}
        message={
          <Trans>
            Every value in the columns you picked is in its code list.
          </Trans>
        }
      />
    );
  }
  const shared = {
    flow: props.flow,
    canEditDictionaries: props.canEditDictionaries,
    addedCodeConflicts,
  };
  return (
    <Stack gap="xl">
      <UnmatchedValuesSection
        {...shared}
        title={<Trans>Values being converted</Trans>}
        rows={rows.converted}
      />
      <UnmatchedValuesSection
        {...shared}
        title={<Trans>Values with no target value</Trans>}
        rows={rows.reference}
      />
    </Stack>
  );
}
