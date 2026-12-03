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
export function InputTextForm(props: Readonly<Props>): JSX.Element {
  const i18n = useI18nMessages();
  const form = useInputTextForm(props);
  const showSubmitButton = props.showSubmitButton ?? true;
  const isSubmitting = props.isSubmitting ?? false;
  const isSubmitDisabled =
    showSubmitButton &&
    (isSubmitting || (Boolean(props.validateOnChange) && !form.isValid()));

  return (
    <form
      onSubmit={form.onSubmit(({ value }) => {
        props.onSubmit?.(value);
      })}
    >
      <Group gap="xs" align="start" wrap="wrap">
        <TextInput
          key={form.key("value")}
          {...form.getInputProps("value")}
          required={props.required ?? false}
          label={props.hideLabel ? undefined : props.label}
          placeholder={props.placeholder}
          style={{ width: props.inputWidth }}
        />
        <InputTextFormActions
          showSubmitButton={showSubmitButton}
          showCancelButton={props.showCancelButton ?? false}
          submitLabel={props.submitButtonLabel ?? i18n.submit}
          cancelLabel={props.cancelButtonLabel ?? i18n.cancel}
          isSubmitting={isSubmitting}
          isSubmitDisabled={isSubmitDisabled}
          onCancel={props.onCancel}
        />
      </Group>
    </form>
  );
}
