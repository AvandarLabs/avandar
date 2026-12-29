import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Group, TextInput } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useState } from "react";
import { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";

type Props = {
  onAdd: (name: string) => void;
};

function _onEnterKey({
  event,
  onSubmit,
}: {
  event: React.KeyboardEvent<HTMLInputElement>;
  onSubmit: () => void;
}): void {
  if (event.key === "Enter") {
    event.preventDefault();
    onSubmit();
  }
}

/** Input row for naming a new manual-entry field on a case type draft. */
export function CaseTypeDraftManualEntryInput(
  props: Readonly<Props>,
): React.ReactNode {
  const { t } = useLingui();
  const [newAttributeName, setNewAttributeName] = useState("");
  const isNewNameReserved =
    ConceptStatus.isReservedAttributeName(newAttributeName);
  const errorText = isNewNameReserved
    ? t`Every case type already has a status. Choose another name.`
    : undefined;

  const onSubmit = (): void => {
    if (isNewNameReserved) {
      return;
    }
    props.onAdd(newAttributeName);
    setNewAttributeName("");
  };

  return (
    <Group gap="xs" wrap="nowrap" mt={2}>
      <TextInput
        size="xs"
        flex={1}
        value={newAttributeName}
        placeholder={t`Add a field, e.g. Review notes`}
        aria-label={t`Add a field filled in by hand`}
        error={errorText}
        onChange={(event) => {
          setNewAttributeName(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          _onEnterKey({ event, onSubmit });
        }}
      />
      <ActionIcon
        size="sm"
        variant="subtle"
        aria-label={t`Add field`}
        disabled={newAttributeName.trim().length === 0 || isNewNameReserved}
        onClick={onSubmit}
      >
        <IconPlus size={14} />
      </ActionIcon>
    </Group>
  );
}
