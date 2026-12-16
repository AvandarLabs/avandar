import { TextareaFormContent } from "./TextareaFormContent";
import { useTextareaForm } from "./useTextareaForm";
import type { TextareaProps } from "@mantine/core";

type ExtraTextareaProps = Omit<
  TextareaProps,
  | "value"
  | "onChange"
  | "defaultValue"
  | "required"
  | "minLength"
  | "label"
  | "onSubmit"
>;

type Props = {
  /**
   * When true, renders without wrapping the component in a `<form>` element.
   * This is useful when you want to use this sub-form as a field in a larger
   * form.
   */
  asField?: boolean;
  defaultValue: string;
  required?: boolean;
  minLength?: number;
  inputWidth?: number | string;
  validateOnChange?: boolean;
  validateOnBlur?: boolean;

  /**
   * Label to display above the Textarea (unless `hideLabel` is true). This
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

  /**
   * If true, the submit button will be disabled until the input value
   * has changed from its initial defaultValue.
   */
  disabledUntilDirty?: boolean;

  onSubmit?: (
    value: string,
    event: React.FormEvent<HTMLFormElement> | undefined,
  ) => void;
  onCancel?: () => void;
  submitButtonLabel?: string;
  cancelButtonLabel?: string;
  isSubmitting?: boolean;
} & ExtraTextareaProps;

/**
 * A textarea field wrapped in a form with validation and a button
 * to submit the value. This is useful for situations where you only
 * need a single field input for multi-line text.
 *
 * The form can be submitted with cmd+enter (Mac) or ctrl+enter (Windows/Linux).
 *
 * If you're using multiple fields, use Mantine's `useForm` hook instead of
 * multiple XField components.
 */
export function TextareaForm({
  asField = false,
  defaultValue,
  required = false,
  minLength,
  validateOnChange = false,
  validateOnBlur = false,
  label,
  hideLabel = false,
  onSubmit,
  ...contentProps
}: Readonly<Props>): JSX.Element {
  const formState = useTextareaForm({
    asField,
    defaultValue,
    required,
    minLength,
    validateOnChange,
    validateOnBlur,
    hideLabel,
    label,
    onSubmit,
  });
  const content = (
    <TextareaFormContent
      {...contentProps}
      required={required}
      label={label}
      hideLabel={hideLabel}
      validateOnChange={validateOnChange}
      formState={formState}
    />
  );

  if (asField) {
    return content;
  }

  const { formRef, formId, onFormSubmit } = formState;
  return (
    <form ref={formRef} id={formId} onSubmit={onFormSubmit}>
      {content}
    </form>
  );
}
