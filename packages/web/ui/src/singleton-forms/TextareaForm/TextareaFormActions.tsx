import { getIsMacPlatform } from "@avandar/browser-utils";
import { Button, Text } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import type { UseTextareaFormReturn } from "./useTextareaForm";

type Props = {
  validateOnChange: boolean;
  formState: UseTextareaFormReturn;
  showSubmitButton?: boolean;
  showCancelButton?: boolean;
  submitButtonLabel?: string;
  cancelButtonLabel?: string;
  isSubmitting?: boolean;
  disabledUntilDirty?: boolean;
  onCancel?: () => void;
};

type GetIsTextareaSubmitDisabledOptions = {
  showSubmitButton: boolean;
  isSubmitting: boolean;
  validateOnChange: boolean;
  disabledUntilDirty: boolean;
  form: UseTextareaFormReturn["form"];
};

function _getIsTextareaSubmitDisabled(
  options: GetIsTextareaSubmitDisabledOptions,
): boolean {
  return (
    options.showSubmitButton &&
    (options.isSubmitting ||
      (options.validateOnChange && !options.form.isValid()) ||
      (options.disabledUntilDirty && !options.form.isDirty()))
  );
}

/** Submit and cancel action buttons for `TextareaForm`. */
export function TextareaFormActions({
  validateOnChange,
  formState,
  showSubmitButton = true,
  showCancelButton = false,
  submitButtonLabel,
  cancelButtonLabel,
  isSubmitting = false,
  disabledUntilDirty = false,
  onCancel,
}: Readonly<Props>): JSX.Element {
  const i18n = useI18nMessages();
  const isSubmitDisabled = _getIsTextareaSubmitDisabled({
    showSubmitButton,
    isSubmitting,
    validateOnChange,
    disabledUntilDirty,
    form: formState.form,
  });
  return (
    <>
      {showSubmitButton ? (
        <Button
          type="submit"
          form={formState.formId}
          loading={isSubmitting}
          onClick={formState.onFieldSubmit}
          disabled={isSubmitDisabled}
        >
          {submitButtonLabel ?? i18n.submit}
          <Text ml="xxs" span size="xs" c="white">
            {getIsMacPlatform() ? "⌘↵" : "Ctrl↵"}
          </Text>
        </Button>
      ) : null}
      {showCancelButton ? (
        <Button variant="default" onClick={onCancel}>
          {cancelButtonLabel ?? i18n.cancel}
        </Button>
      ) : null}
    </>
  );
}
