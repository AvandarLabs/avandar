import { isEmail } from "@mantine/form";
import { useForm } from "@ui/hooks/useForm/useForm";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import type { InputTextFormActions } from "./InputTextFormActions";
import type { ComponentProps, ReactNode } from "react";

type SingleInputForm = {
  value: string;
};

type UseInputTextFormParams = {
  defaultValue: string;
  minLength?: number;
  validateOnChange?: boolean;
  validateOnBlur?: boolean;
  hideLabel?: boolean;
  label?: string;
  type?: "email" | "text";
  showSubmitButton?: boolean;
  showCancelButton?: boolean;
  submitButtonLabel?: string;
  cancelButtonLabel?: string;
  isSubmitting?: boolean;
  onCancel?: () => void;
};

type UseInputTextFormReturn = {
  form: ReturnType<typeof useForm<SingleInputForm>>;
  actionsProps: ComponentProps<typeof InputTextFormActions>;
};

function _validateInputTextValue(options: {
  value: string;
  params: Pick<
    UseInputTextFormParams,
    "minLength" | "hideLabel" | "label" | "type"
  >;
  i18n: ReturnType<typeof useI18nMessages>;
}): ReactNode {
  const { value, params, i18n } = options;
  const { minLength, hideLabel = false, label, type = "text" } = params;
  if (value.trim().length === 0) {
    return i18n.fieldCannotBeEmpty;
  }
  if (minLength && value.length < minLength) {
    const fieldName = hideLabel || label === undefined ? i18n.thisField : label;
    return i18n.fieldMinLength({ fieldName, minLength });
  }
  if (type === "email") {
    return isEmail(i18n.invalidEmail)(value);
  }
  return null;
}

function _buildInputTextActionsProps(options: {
  params: Readonly<UseInputTextFormParams>;
  form: ReturnType<typeof useForm<SingleInputForm>>;
  i18n: ReturnType<typeof useI18nMessages>;
}): ComponentProps<typeof InputTextFormActions> {
  const { params, form, i18n } = options;
  const showSubmitButton = params.showSubmitButton ?? true;
  const isSubmitting = params.isSubmitting ?? false;
  const validateOnChange = params.validateOnChange ?? false;
  return {
    showSubmitButton,
    showCancelButton: params.showCancelButton ?? false,
    submitLabel: params.submitButtonLabel ?? i18n.submit,
    cancelLabel: params.cancelButtonLabel ?? i18n.cancel,
    isSubmitting,
    isSubmitDisabled:
      showSubmitButton &&
      (isSubmitting || (validateOnChange && !form.isValid())),
    onCancel: params.onCancel,
  };
}

/** Creates the validated form and action button props for `InputTextForm`. */
export function useInputTextForm(
  params: Readonly<UseInputTextFormParams>,
): UseInputTextFormReturn {
  const i18n = useI18nMessages();
  const form = useForm<SingleInputForm>({
    mode: "uncontrolled",
    initialValues: { value: params.defaultValue },
    validateInputOnBlur: params.validateOnBlur ?? false,
    validateInputOnChange: params.validateOnChange ?? false,
    validate: {
      value: (value) => {
        return _validateInputTextValue({ value, params, i18n });
      },
    },
  });

  return {
    form,
    actionsProps: _buildInputTextActionsProps({ params, form, i18n }),
  };
}
