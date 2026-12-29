import { Button, Group, Table } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { EditButton } from "../../../buttons/EditButton";

type Props = {
  isEditing: boolean;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
};

/** Renders the trailing edit/save/cancel action cell of `ObjectTableRow`. */
export function ObjectTableRowActionCell({
  isEditing,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
}: Props): JSX.Element {
  const i18n = useI18nMessages();

  if (isEditing) {
    return (
      <Table.Td>
        <Group gap="xxs">
          <Button size="compact-sm" variant="light" onClick={onSaveEdit}>
            {i18n.save}
          </Button>
          <Button size="compact-sm" variant="default" onClick={onCancelEdit}>
            {i18n.cancel}
          </Button>
        </Group>
      </Table.Td>
    );
  }

  return (
    <Table.Td>
      <EditButton as="button" onClick={onStartEdit} />
    </Table.Td>
  );
}
