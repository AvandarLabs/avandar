import { noop } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useId } from "react";
import { makeStatusSetEditorActions } from "@/components/caseStatuses/StatusSetEditor/makeStatusSetEditorActions";
import { RemovedStatusList } from "@/components/caseStatuses/StatusSetEditor/RemovedStatusList";
import css from "@/components/caseStatuses/StatusSetEditor/StatusSetEditor.module.css";
import { StatusSetSortableList } from "@/components/caseStatuses/StatusSetEditor/StatusSetSortableList";
import { useStatusSetIssueMessages } from "@/components/caseStatuses/StatusSetEditor/useStatusSetIssueMessages";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { StatusReplacements } from "@/components/caseStatuses/StatusSetEditor/StatusSetEditor.types";
import type { ReactNode } from "react";

const NO_SAVED_STATUSES: readonly ConceptStatus.T[] = [];
const NO_RECORD_COUNTS: Partial<Record<ConceptStatus.Id, number>> = {};
const NO_REPLACEMENTS: StatusReplacements = {};

type Props = {
  /** The statuses being edited, in display order, and the default. */
  value: ConceptStatus.SetValue;

  onChange: (value: ConceptStatus.SetValue) => void;

  /** Edit mode: the statuses as saved. Leave unset when creating. */
  savedStatuses?: readonly ConceptStatus.T[];

  /** Edit mode: how many records hold each saved status. */
  recordCounts?: Partial<Record<ConceptStatus.Id, number>>;

  /** Edit mode: where each removed saved status's records move. */
  replacements?: StatusReplacements;

  onReplacementsChange?: (replacements: StatusReplacements) => void;
};

type UseStatusSetEditorModelResult = {
  savedStatuses: readonly ConceptStatus.T[];
  recordCounts: Partial<Record<ConceptStatus.Id, number>>;
  replacements: StatusReplacements;
  onReplacementsChange: (replacements: StatusReplacements) => void;
  radioName: string;
  actions: ReturnType<typeof makeStatusSetEditorActions>;
  issueMessages: ReturnType<typeof useStatusSetIssueMessages>;
};

function useStatusSetEditorModel(
  props: Readonly<Props>,
): UseStatusSetEditorModelResult {
  const savedStatuses = props.savedStatuses ?? NO_SAVED_STATUSES;
  const recordCounts = props.recordCounts ?? NO_RECORD_COUNTS;
  const replacements = props.replacements ?? NO_REPLACEMENTS;
  const onReplacementsChange = props.onReplacementsChange ?? noop;
  const radioName = useId();
  const actions = makeStatusSetEditorActions({
    value: props.value,
    onChange: props.onChange,
    replacements,
    onReplacementsChange,
  });
  const issueMessages = useStatusSetIssueMessages({
    value: props.value,
    savedStatuses,
    recordCounts,
    replacements,
  });
  return {
    savedStatuses,
    recordCounts,
    replacements,
    onReplacementsChange,
    radioName,
    actions,
    issueMessages,
  };
}

/**
 * Edits a case type's statuses: their order, color, name, and description,
 * and which one new records start in.
 *
 * It is controlled: every edit reports a whole new set value and nothing is
 * kept inside. Problems are shown where they can be fixed, never as a
 * blocking dialog, and the caller decides whether the set can be saved with
 * `ConceptStatus.findSetIssues`. In edit mode it also receives the saved
 * statuses and their record counts, so a removed status that still has
 * records can ask where those records go.
 */
export function StatusSetEditor(props: Readonly<Props>): ReactNode {
  const model = useStatusSetEditorModel(props);

  return (
    <Stack gap="sm" className={css.statusSetEditor}>
      <StatusSetSortableList
        value={props.value}
        radioName={model.radioName}
        errorsByStatusId={model.issueMessages.byStatusId}
        actions={model.actions}
      />
      <RemovedStatusList
        value={props.value}
        savedStatuses={model.savedStatuses}
        recordCounts={model.recordCounts}
        replacements={model.replacements}
        errorsByStatusId={model.issueMessages.byStatusId}
        onReplacementsChange={model.onReplacementsChange}
      />
      {model.issueMessages.forSet.map((message) => {
        return (
          <Text key={message} size="sm" c="danger" role="alert">
            {message}
          </Text>
        );
      })}
      <div>
        <Button
          variant="default"
          size="compact-sm"
          leftSection={<IconPlus size={14} aria-hidden />}
          onClick={model.actions.addStatus}
        >
          <Trans>Add status</Trans>
        </Button>
      </div>
    </Stack>
  );
}
