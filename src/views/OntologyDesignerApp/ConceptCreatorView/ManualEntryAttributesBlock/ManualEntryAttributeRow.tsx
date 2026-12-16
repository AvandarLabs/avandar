import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Checkbox, Group, Stack, TextInput } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import type {
  AttributeFormValues,
  ConceptFormValues,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { FormType } from "@avandar/ui/hooks";

type Props = {
  conceptForm: FormType<ConceptFormValues>;
  attribute: AttributeFormValues;
  index: number;
};

function _replaceManualAttributeName({
  conceptForm,
  attribute,
  index,
  name,
}: {
  conceptForm: FormType<ConceptFormValues>;
  attribute: AttributeFormValues;
  index: number;
  name: string;
}): void {
  // Reconstruct the array so label and identifier selects rebuild.
  conceptForm.replaceListItem("manualEntryAttributes", index, {
    ...attribute,
    name,
  });
}

type ManualEntryFieldKey = "name" | "allowManualEdit" | "isArray";
type InputPropsOptions = Parameters<
  FormType<ConceptFormValues>["getInputProps"]
>[1];
type InputPropsResult = ReturnType<
  FormType<ConceptFormValues>["getInputProps"]
>;

type ManualEntryRowHandlers = {
  keys: Record<ManualEntryFieldKey, string>;
  inputProps: Record<
    ManualEntryFieldKey,
    (options?: InputPropsOptions) => InputPropsResult
  >;
  onNameChange: (event: { currentTarget: { value: string } }) => void;
  onRemove: () => void;
};

function useManualEntryRowHandlers(
  props: Readonly<Props>,
): ManualEntryRowHandlers {
  const { conceptForm, attribute, index } = props;
  const [keys, inputProps] = conceptForm.keysAndProps(
    `manualEntryAttributes.${index}`,
    ["name", "allowManualEdit", "isArray"],
  );
  const onNameChange = (event: { currentTarget: { value: string } }) => {
    _replaceManualAttributeName({
      conceptForm,
      attribute,
      index,
      name: event.currentTarget.value,
    });
  };
  const onRemove = () => {
    conceptForm.removeListItem("manualEntryAttributes", index);
  };
  return { keys, inputProps, onNameChange, onRemove };
}

/**
 * Single editable manual-entry attribute row inside
 * `ManualEntryAttributesBlock`.
 */
export function ManualEntryAttributeRow(props: Readonly<Props>): JSX.Element {
  const { t } = useLingui();
  const { keys, inputProps, onNameChange, onRemove } =
    useManualEntryRowHandlers(props);

  return (
    <Stack>
      <Group>
        <TextInput
          key={keys.name}
          required
          label={t`Field name`}
          placeholder={t`Enter a name for the field`}
          flex={1}
          {...inputProps.name()}
          onChange={onNameChange}
        />
        <ActionIcon color="red" onClick={onRemove}>
          <IconTrash size={16} />
        </ActionIcon>
      </Group>
      <Group>
        <Checkbox
          key={keys.allowManualEdit}
          label={t`Allow manual edit`}
          {...inputProps.allowManualEdit({ type: "checkbox" })}
        />
        <Checkbox
          key={keys.isArray}
          label={t`Allow multiple values`}
          {...inputProps.isArray({ type: "checkbox" })}
        />
      </Group>
    </Stack>
  );
}
