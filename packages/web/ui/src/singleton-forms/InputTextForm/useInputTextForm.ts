import { isEmail, isNotEmpty } from "@mantine/form";
import { useForm } from "@ui/hooks/useForm/useForm";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import type { InputTextFormActions } from "./InputTextFormActions";
import type { FormType } from "@ui/hooks/useForm/useForm.types";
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
  form: FormType<SingleInputForm>;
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
  const emptyError = isNotEmpty(i18n.fieldCannotBeEmpty)(value);
  if (emptyError) {
    return emptyError;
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
  isValid: boolean;
  i18n: ReturnType<typeof useI18nMessages>;
}): ComponentProps<typeof InputTextFormActions> {
  const { params, isValid, i18n } = options;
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
      showSubmitButton && (isSubmitting || (validateOnChange && !isValid)),
    onCancel: params.onCancel,
  };
}

/** Creates the validated form and action button props for `InputTextForm`. */
export function useInputTextForm(
  params: Readonly<UseInputTextFormParams>,
): UseInputTextFormReturn {
  const i18n = useI18nMessages();
  const form = useForm<SingleInputForm>({
    initialValues: { value: params.defaultValue },
    validateInputOnBlur: params.validateOnBlur ?? false,
    validateInputOnChange: params.validateOnChange ?? false,
    validate: {
      value: (value) => {
        return _validateInputTextValue({ value, params, i18n });
      },
    },
  });

  // `isValid` does not subscribe to the value it checks, so subscribe here.
  form.useWatchValue("value");
  const isValid = form.isValid() === true;

  return {
    form,
    actionsProps: _buildInputTextActionsProps({ params, isValid, i18n }),
  };
}
