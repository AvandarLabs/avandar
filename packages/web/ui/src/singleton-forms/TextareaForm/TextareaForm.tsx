import { getIsMacPlatform } from "@avandar/browser-utils";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { useId } from "react";
import { TextareaFormContent } from "./TextareaFormContent";
import { useTextareaForm } from "./useTextareaForm";
import type { TextareaProps } from "@mantine/core";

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
} & Omit<
  TextareaProps,
  "defaultValue" | "required" | "minLength" | "label" | "onSubmit"
>;

function _getIsTextareaSubmitDisabled(args: {
  showSubmitButton: boolean;
  isSubmitting: boolean;
  validateOnChange: boolean;
  disabledUntilDirty: boolean;
  form: ReturnType<typeof useTextareaForm>["form"];
}): boolean {
  return (
    args.showSubmitButton &&
    (args.isSubmitting ||
      (args.validateOnChange && !args.form.isValid()) ||
      (args.disabledUntilDirty && !args.form.isDirty()))
  );
}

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
  inputWidth,
  validateOnChange = false,
  validateOnBlur = false,
  label,
  hideLabel = false,
  isSubmitting = false,
  onSubmit,
  onCancel,
  showSubmitButton = true,
  showCancelButton = false,
  submitButtonLabel,
  cancelButtonLabel,
  disabledUntilDirty = false,
  ...moreTextareaProps
}: Props): JSX.Element {
  const i18n = useI18nMessages();
  const formId = useId();
  const { form, formRef, onFormSubmit, onTextareaKeyDown } = useTextareaForm({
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
      formId={formId}
      asField={asField}
      required={required}
      label={label}
      hideLabel={hideLabel}
      inputWidth={inputWidth}
      textareaKey={form.key("value")}
      textareaInputProps={form.getInputProps("value")}
      onTextareaKeyDown={onTextareaKeyDown}
      moreTextareaProps={moreTextareaProps}
      showSubmitButton={showSubmitButton}
      showCancelButton={showCancelButton}
      submitLabel={submitButtonLabel ?? i18n.submit}
      cancelLabel={cancelButtonLabel ?? i18n.cancel}
      shortcutText={getIsMacPlatform() ? "⌘↵" : "Ctrl↵"}
      isSubmitting={isSubmitting}
      isSubmitDisabled={_getIsTextareaSubmitDisabled({
        showSubmitButton,
        isSubmitting,
        validateOnChange,
        disabledUntilDirty,
        form,
      })}
      onFieldSubmit={() => {
        onFormSubmit();
      }}
      onCancel={onCancel}
    />
  );

  return asField ? (
    content
  ) : (
    <form ref={formRef} id={formId} onSubmit={onFormSubmit}>
      {content}
    </form>
  );
}
