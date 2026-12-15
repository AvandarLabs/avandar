import { prop } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Button, Group, Stack } from "@mantine/core";
import { useMemo, useState } from "react";
import { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import { StatusSetEditor } from "@/components/caseStatuses/StatusSetEditor/StatusSetEditor";
import { RenameWarning } from "@/views/OntologyDesignerApp/ConceptMetaView/EditStatusesModal/EditStatusesForm/RenameWarning";
import { SaveErrorCallout } from "@/views/OntologyDesignerApp/ConceptMetaView/EditStatusesModal/EditStatusesForm/SaveErrorCallout";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { StatusReplacements } from "@/components/caseStatuses/StatusSetEditor/StatusSetEditor.types";
import type { Dispatch, ReactNode, SetStateAction } from "react";

type Props = {
  conceptId: Concept.Id;
  /** The saved statuses, in position order. */
  savedStatuses: readonly ConceptStatus.T[];
  defaultStatusId: ConceptStatus.Id;
  recordCounts: Partial<Record<ConceptStatus.Id, number>>;
  isSaving: boolean;
  /** The last save's failure, shown as translated copy. */
  saveError: unknown;
  onCancel: () => void;
  onSave: (payload: ConceptStatus.SavePayload) => void;
};

type EditStatusesFormState = {
  value: ConceptStatus.SetValue;
  setValue: Dispatch<SetStateAction<ConceptStatus.SetValue>>;
  replacements: StatusReplacements;
  setReplacements: Dispatch<SetStateAction<StatusReplacements>>;
  canSave: boolean;
  onSaveClick: () => void;
};

type UseEditStatusesFormStateOptions = {
  conceptId: Concept.Id;
  savedStatuses: readonly ConceptStatus.T[];
  defaultStatusId: ConceptStatus.Id;
  recordCounts: Partial<Record<ConceptStatus.Id, number>>;
  onSave: (payload: ConceptStatus.SavePayload) => void;
};

function useEditStatusesFormState(
  options: UseEditStatusesFormStateOptions,
): EditStatusesFormState {
  const { conceptId, savedStatuses, defaultStatusId, recordCounts, onSave } =
    options;
  const [value, setValue] = useState<ConceptStatus.SetValue>(() => {
    return { statuses: ConceptStatus.toDrafts(savedStatuses), defaultStatusId };
  });
  const [replacements, setReplacements] = useState<StatusReplacements>({});
  const savedStatusIds = useMemo(() => {
    return savedStatuses.map(prop("id"));
  }, [savedStatuses]);
  const canSave =
    ConceptStatus.findSetIssues({
      value,
      recordCounts,
      savedStatusIds,
      replacements,
    }).length === 0;
  const onSaveClick = () => {
    onSave(
      ConceptStatus.buildSavePayload({
        conceptId,
        value,
        savedStatusIds,
        replacements,
      }),
    );
  };

  return {
    value,
    setValue,
    replacements,
    setReplacements,
    canSave,
    onSaveClick,
  };
}

/**
 * Edits a saved case type's statuses. It starts from the saved set, keeps
 * the edits and the replacements for removed statuses, and only offers Save
 * once `ConceptStatus.findSetIssues` finds nothing to fix.
 */
export function EditStatusesForm(props: Readonly<Props>): ReactNode {
  const form = useEditStatusesFormState(props);

  return (
    <Stack gap="md">
      <StatusSetEditor
        value={form.value}
        onChange={form.setValue}
        savedStatuses={props.savedStatuses}
        recordCounts={props.recordCounts}
        replacements={form.replacements}
        onReplacementsChange={form.setReplacements}
      />
      <RenameWarning
        savedStatuses={props.savedStatuses}
        statuses={form.value.statuses}
      />
      <SaveErrorCallout saveError={props.saveError} />
      <Group justify="flex-end" gap="xs">
        <Button variant="default" onClick={props.onCancel}>
          <Trans>Cancel</Trans>
        </Button>
        <Button
          loading={props.isSaving}
          disabled={!form.canSave}
          onClick={form.onSaveClick}
        >
          <Trans>Save statuses</Trans>
        </Button>
      </Group>
    </Stack>
  );
}
