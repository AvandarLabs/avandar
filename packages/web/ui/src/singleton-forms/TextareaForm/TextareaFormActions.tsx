import { Button, Text } from "@mantine/core";

type Props = {
  formId: string;
  asField: boolean;
  showSubmitButton: boolean;
  showCancelButton: boolean;
  submitLabel: string;
  cancelLabel: string;
  shortcutText: string;
  isSubmitting: boolean;
  isSubmitDisabled: boolean;
  onFieldSubmit: () => void;
  onCancel?: () => void;
};

/** Submit and cancel action buttons for `TextareaForm`. */
export function TextareaFormActions({
  formId,
  asField,
  showSubmitButton,
  showCancelButton,
  submitLabel,
  cancelLabel,
  shortcutText,
  isSubmitting,
  isSubmitDisabled,
  onFieldSubmit,
  onCancel,
}: Props): JSX.Element {
  return (
    <>
      {showSubmitButton ? (
        <Button
          type="submit"
          form={formId}
          loading={isSubmitting}
          onClick={asField ? onFieldSubmit : undefined}
          disabled={isSubmitDisabled}
        >
          {submitLabel}
          <Text ml="xxs" span size="xs" c="white">
            {shortcutText}
          </Text>
        </Button>
      ) : null}
      {showCancelButton ? (
        <Button variant="default" onClick={onCancel}>
          {cancelLabel}
        </Button>
      ) : null}
    </>
  );
}
