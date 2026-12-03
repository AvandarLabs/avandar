import { getIsMacPlatform } from "@avandar/browser-utils";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { useId } from "react";
import { TextareaFormContent } from "./TextareaFormContent";
import { useTextareaForm } from "./useTextareaForm";
import type { TextareaFormActions } from "./TextareaFormActions";
import type { TextareaProps } from "@mantine/core";
import type { ComponentProps } from "react";

type ExtraTextareaProps = Omit<
  TextareaProps,
  "defaultValue" | "required" | "minLength" | "label" | "onSubmit"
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

function _extractExtraTextareaProps(
  props: Readonly<Props>,
): ExtraTextareaProps {
  const {
    asField: _asField,
    defaultValue: _defaultValue,
    required: _required,
    minLength: _minLength,
    inputWidth: _inputWidth,
    validateOnChange: _validateOnChange,
    validateOnBlur: _validateOnBlur,
    label: _label,
    hideLabel: _hideLabel,
    isSubmitting: _isSubmitting,
    onSubmit: _onSubmit,
    onCancel: _onCancel,
    showSubmitButton: _showSubmitButton,
    showCancelButton: _showCancelButton,
    submitButtonLabel: _submitButtonLabel,
    cancelButtonLabel: _cancelButtonLabel,
    disabledUntilDirty: _disabledUntilDirty,
    ...moreTextareaProps
  } = props;
  return moreTextareaProps;
}

function _buildTextareaActionsProps(options: {
  props: Readonly<Props>;
  formId: string;
  form: ReturnType<typeof useTextareaForm>["form"];
  onFormSubmit: () => void;
  i18n: ReturnType<typeof useI18nMessages>;
}): ComponentProps<typeof TextareaFormActions> {
  const { props, formId, form, onFormSubmit, i18n } = options;
  const showSubmitButton = props.showSubmitButton ?? true;
  const isSubmitting = props.isSubmitting ?? false;
  const isSubmitDisabled =
    showSubmitButton &&
    (isSubmitting ||
      (Boolean(props.validateOnChange) && !form.isValid()) ||
      (Boolean(props.disabledUntilDirty) && !form.isDirty()));

  return {
    formId,
    asField: props.asField ?? false,
    showSubmitButton,
    showCancelButton: props.showCancelButton ?? false,
    submitLabel: props.submitButtonLabel ?? i18n.submit,
    cancelLabel: props.cancelButtonLabel ?? i18n.cancel,
    shortcutText: getIsMacPlatform() ? "⌘↵" : "Ctrl↵",
    isSubmitting,
    isSubmitDisabled,
    onFieldSubmit: () => {
      onFormSubmit();
    },
    onCancel: props.onCancel,
  };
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
export function TextareaForm(props: Readonly<Props>): JSX.Element {
  const i18n = useI18nMessages();
  const formId = useId();
  const { form, formRef, onFormSubmit, onTextareaKeyDown } =
    useTextareaForm(props);
  const actions = _buildTextareaActionsProps({
    props,
    formId,
    form,
    onFormSubmit,
    i18n,
  });
  const content = (
    <TextareaFormContent
      required={props.required ?? false}
      label={props.label}
      hideLabel={props.hideLabel ?? false}
      inputWidth={props.inputWidth}
      textareaKey={form.key("value")}
      textareaInputProps={form.getInputProps("value")}
      onTextareaKeyDown={onTextareaKeyDown}
      moreTextareaProps={_extractExtraTextareaProps(props)}
      actions={actions}
    />
  );

  return props.asField ? (
    content
  ) : (
    <form ref={formRef} id={formId} onSubmit={onFormSubmit}>
      {content}
    </form>
  );
}
