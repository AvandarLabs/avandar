import { Group, TextInput } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { InputTextFormActions } from "./InputTextFormActions";
import { useInputTextForm } from "./useInputTextForm";

type Props = {
  defaultValue: string;
  required?: boolean;
  minLength?: number;
  inputWidth?: number | string;
  validateOnChange?: boolean;
  validateOnBlur?: boolean;
  placeholder?: string;

  /**
   * Type of input. If "email", the input will be validated as an email address.
   */
  type?: "email" | "text";

  /**
   * Label to display above the InputText (unless `hideLabel` is true). This
   * label is also used in the validation error message.
   */
  label?: string;
  hideLabel?: boolean;

  /**
   * Whether to show a submit button. If true, the `onSubmit` prop will be
   * called with the value when the form is submitted.
   */
  showSubmitButton?: boolean;

  /**
   * Whether to show a cancel button. If true, the `onCancel` prop will be
   * called when the cancel button is clicked.
   */
  showCancelButton?: boolean;

  onSubmit?: (value: string) => void;
  onCancel?: () => void;
  submitButtonLabel?: string;
  cancelButtonLabel?: string;
  isSubmitting?: boolean;
};

/**
 * A text input field wrapped in a form with validation and a button
 * to submit the value. This is useful for situations where you only
 * need a single field input.
 *
 * If you're using multiple fields, use Mantine's `useForm` hook instead of
 * multiple XField components.
 */
export function InputTextForm({
  defaultValue,
  required = false,
  minLength,
  inputWidth,
  validateOnChange = false,
  validateOnBlur = false,
  placeholder,
  type,
  label,
  hideLabel = false,
  showSubmitButton = true,
  showCancelButton = false,
  onSubmit,
  onCancel,
  submitButtonLabel,
  cancelButtonLabel,
  isSubmitting = false,
}: Props): JSX.Element {
  const i18n = useI18nMessages();
  const form = useInputTextForm({
    defaultValue,
    minLength,
    validateOnChange,
    validateOnBlur,
    hideLabel,
    label,
    type,
  });

  return (
    <form
      onSubmit={form.onSubmit(({ value }) => {
        onSubmit?.(value);
      })}
    >
      <Group gap="xs" align="start" wrap="wrap">
        <TextInput
          key={form.key("value")}
          {...form.getInputProps("value")}
          required={required}
          label={hideLabel ? undefined : label}
          placeholder={placeholder}
          style={{ width: inputWidth }}
        />
        <InputTextFormActions
          showSubmitButton={showSubmitButton}
          showCancelButton={showCancelButton}
          submitLabel={submitButtonLabel ?? i18n.submit}
          cancelLabel={cancelButtonLabel ?? i18n.cancel}
          isSubmitting={isSubmitting}
          isSubmitDisabled={
            showSubmitButton &&
            (isSubmitting || (validateOnChange && !form.isValid()))
          }
          onCancel={onCancel}
        />
      </Group>
    </form>
  );
}
