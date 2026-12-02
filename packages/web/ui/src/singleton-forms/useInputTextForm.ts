import { isEmail } from "@mantine/form";
import { useForm } from "@ui/hooks/useForm/useForm";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import type { ReactNode } from "react";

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
};

function _validateInputTextValue(
  value: string,
  params: Pick<
    UseInputTextFormParams,
    "minLength" | "hideLabel" | "label" | "type"
  > & { i18n: ReturnType<typeof useI18nMessages> },
): ReactNode {
  const { minLength, hideLabel = false, label, type = "text", i18n } = params;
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

/** Creates the validated Mantine form instance for `InputTextForm`. */
export function useInputTextForm(
  params: UseInputTextFormParams,
): ReturnType<typeof useForm<SingleInputForm>> {
  const i18n = useI18nMessages();
  return useForm<SingleInputForm>({
    mode: "uncontrolled",
    initialValues: { value: params.defaultValue },
    validateInputOnBlur: params.validateOnBlur ?? false,
    validateInputOnChange: params.validateOnChange ?? false,
    validate: {
      value: (value) => {
        return _validateInputTextValue(value, { ...params, i18n });
      },
    },
  });
}
