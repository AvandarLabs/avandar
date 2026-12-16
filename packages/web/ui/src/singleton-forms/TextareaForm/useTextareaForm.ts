import { isNotEmpty } from "@mantine/form";
import { getHotkeyHandler } from "@mantine/hooks";
import { useForm } from "@ui/hooks/useForm/useForm";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { useId, useRef } from "react";
import type { FormType } from "@ui/hooks/useForm/useForm.types";
import type {
  FormEvent,
  KeyboardEventHandler,
  ReactNode,
  RefObject,
} from "react";

type SingleInputForm = {
  value: string;
};

type UseTextareaFormParams = {
  defaultValue: string;
  required?: boolean;
  minLength?: number;
  validateOnBlur?: boolean;
  validateOnChange?: boolean;
  hideLabel?: boolean;
  label?: string;
  asField?: boolean;
  onSubmit?: (
    value: string,
    event: FormEvent<HTMLFormElement> | undefined,
  ) => void;
};

/** State, refs, and handlers shared across `TextareaForm` sub-components. */
export type UseTextareaFormReturn = {
  formId: string;
  form: FormType<SingleInputForm>;
  formRef: RefObject<HTMLFormElement | null>;
  onFormSubmit: (event?: FormEvent<HTMLFormElement>) => void;
  onFieldSubmit: (() => void) | undefined;
  onTextareaKeyDown: KeyboardEventHandler<HTMLTextAreaElement>;
};

function _validateTextareaValue({
  value,
  params,
}: {
  value: string;
  params: Pick<
    UseTextareaFormParams,
    "required" | "minLength" | "hideLabel" | "label"
  > & { i18n: ReturnType<typeof useI18nMessages> };
}): ReactNode {
  const {
    required = false,
    minLength,
    hideLabel = false,
    label,
    i18n,
  } = params;
  const emptyError = required
    ? isNotEmpty(i18n.fieldCannotBeEmpty)(value)
    : null;
  if (emptyError) {
    return emptyError;
  }
  if (minLength && value.length < minLength) {
    const fieldName = hideLabel || !label ? i18n.thisField : label;
    return i18n.fieldMinLength({ fieldName, minLength });
  }
  return null;
}

function _buildTextareaKeyDownHandler(options: {
  asField?: boolean;
  onFormSubmit: () => void;
  formRef: RefObject<HTMLFormElement | null>;
}): KeyboardEventHandler<HTMLTextAreaElement> {
  return getHotkeyHandler([
    [
      "mod+Enter",
      (event) => {
        event.preventDefault();
        if (options.asField) {
          options.onFormSubmit();
        } else {
          options.formRef.current?.requestSubmit();
        }
      },
    ],
  ]);
}

/** Manages validation, submission, and hotkeys for `TextareaForm`. */
export function useTextareaForm(
  params: UseTextareaFormParams,
): UseTextareaFormReturn {
  const i18n = useI18nMessages();
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm<SingleInputForm>({
    initialValues: { value: params.defaultValue },
    validateInputOnBlur: params.validateOnBlur ?? false,
    validateInputOnChange: params.validateOnChange ?? false,
    validate: {
      value: (value) => {
        return _validateTextareaValue({
          value,
          params: { ...params, i18n },
        });
      },
    },
  });

  const onFormSubmit = form.onSubmit(({ value }, event) => {
    params.onSubmit?.(value, event);
  });

  const onTextareaKeyDown = _buildTextareaKeyDownHandler({
    asField: params.asField,
    onFormSubmit,
    formRef,
  });

  const onFieldSubmit = params.asField
    ? () => {
        onFormSubmit();
      }
    : undefined;

  return {
    formId,
    form,
    formRef,
    onFormSubmit,
    onFieldSubmit,
    onTextareaKeyDown,
  };
}
