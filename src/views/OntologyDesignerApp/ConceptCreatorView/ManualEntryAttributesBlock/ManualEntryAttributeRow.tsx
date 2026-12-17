import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Checkbox, Group, Stack, TextInput } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import type { ConceptFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { FormType } from "@avandar/ui/hooks";

type Props = {
  conceptForm: FormType<ConceptFormValues>;
  index: number;
};

/**
 * Single editable manual-entry attribute row inside
 * `ManualEntryAttributesBlock`.
 */
export function ManualEntryAttributeRow({
  conceptForm,
  index,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();

  return (
    <Stack>
      <Group>
        <TextInput
          required
          label={t`Field name`}
          placeholder={t`Enter a name for the field`}
          flex={1}
          {...conceptForm.getInputProps(`manualEntryAttributes.${index}.name`)}
        />
        <ActionIcon
          color="red"
          onClick={() => {
            conceptForm.removeListItem("manualEntryAttributes", index);
          }}
        >
          <IconTrash size={16} />
        </ActionIcon>
      </Group>
      <Group>
        <Checkbox
          label={t`Allow manual edit`}
          {...conceptForm.getInputProps(
            `manualEntryAttributes.${index}.allowManualEdit`,
            { type: "checkbox" },
          )}
        />
        <Checkbox
          label={t`Allow multiple values`}
          {...conceptForm.getInputProps(
            `manualEntryAttributes.${index}.isArray`,
            { type: "checkbox" },
          )}
        />
      </Group>
    </Stack>
  );
}
