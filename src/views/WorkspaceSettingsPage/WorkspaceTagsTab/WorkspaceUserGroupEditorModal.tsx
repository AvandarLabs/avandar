import { Trans, useLingui } from "@lingui/react/macro";
import { Button, ColorInput, Modal, Stack, TextInput } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  opened: boolean;
  isEditing: boolean;
  nameDraft: string;
  colorDraft: string;
  isSaving: boolean;
  onClose: () => void;
  onNameChange: (name: string) => void;
  onColorChange: (color: string) => void;
  onSave: () => void;
};

/** Create/edit modal for workspace user-group name and color. */
export function WorkspaceUserGroupEditorModal({
  opened,
  isEditing,
  nameDraft,
  colorDraft,
  isSaving,
  onClose,
  onNameChange,
  onColorChange,
  onSave,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={isEditing ? t`Edit user group` : t`New user group`}
    >
      <Stack gap="md">
        <TextInput
          label={t`Name`}
          value={nameDraft}
          onChange={(e) => {
            onNameChange(e.currentTarget.value);
          }}
        />
        <ColorInput
          label={t`Color`}
          value={colorDraft}
          onChange={onColorChange}
        />
        <Button loading={isSaving} onClick={onSave}>
          <Trans>Save</Trans>
        </Button>
      </Stack>
    </Modal>
  );
}
