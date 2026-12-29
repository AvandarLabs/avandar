import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Textarea, TextInput } from "@mantine/core";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import type { ChangeEvent, ReactNode } from "react";

type Props = {
  name: string;
  description: string;
  isInserting: boolean;
  isSubmitDisabled: boolean;
  onNameChange: (nextName: string) => void;
  onDescriptionChange: (nextDescription: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
};

function _makeValueChangeHandler(
  onChange: (nextValue: string) => void,
): (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void {
  return (event) => {
    onChange(event.currentTarget.value);
  };
}

/**
 * Form fields and submit controls inside `NewDataDictionaryModal`.
 *
 * Uses no `required` attribute on the name input: its asterisk joins the
 * label's text, and the disabled Create button already says a name is needed.
 */
export function NewDataDictionaryForm(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        props.onSubmit();
      }}
    >
      <Stack gap="md">
        <TextInput
          label={t`Name`}
          placeholder={t`NYS measles case report`}
          value={props.name}
          onChange={_makeValueChangeHandler(props.onNameChange)}
          data-autofocus
        />
        <Textarea
          label={t`Description`}
          placeholder={t`What these values cover and where they come from`}
          value={props.description}
          onChange={_makeValueChangeHandler(props.onDescriptionChange)}
          rows={3}
        />
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={props.onCancel}>
            <Trans>Cancel</Trans>
          </Button>
          <OfflineGated>
            <Button
              type="submit"
              loading={props.isInserting}
              disabled={props.isSubmitDisabled}
            >
              <Trans>Create dictionary</Trans>
            </Button>
          </OfflineGated>
        </Group>
      </Stack>
    </form>
  );
}
