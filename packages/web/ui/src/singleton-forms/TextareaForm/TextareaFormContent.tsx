import { Group, Textarea } from "@mantine/core";
import { TextareaFormActions } from "./TextareaFormActions";
import type { useTextareaForm } from "./useTextareaForm";
import type { TextareaProps } from "@mantine/core";
import type { KeyboardEventHandler } from "react";

type TextareaInputProps = ReturnType<
  ReturnType<typeof useTextareaForm>["form"]["getInputProps"]
>;

type Props = {
  formId: string;
  asField: boolean;
  required: boolean;
  label?: string;
  hideLabel: boolean;
  inputWidth?: number | string;
  textareaKey: string;
  textareaInputProps: TextareaInputProps;
  onTextareaKeyDown: KeyboardEventHandler<HTMLTextAreaElement>;
  moreTextareaProps: Omit<
    TextareaProps,
    "defaultValue" | "required" | "minLength" | "label" | "onSubmit"
  >;
  showSubmitButton: boolean;
  showCancelButton: boolean;
  submitLabel: string;
  cancelLabel: string;
  shortcutText: string;
  isSubmitting: boolean;
  isSubmitDisabled: boolean;
  onFieldSubmit: () => void;
  onCancel?: () => void;
};

/** Renders the textarea input and action buttons row for `TextareaForm`. */
export function TextareaFormContent({
  formId,
  asField,
  required,
  label,
  hideLabel,
  inputWidth,
  textareaKey,
  textareaInputProps,
  onTextareaKeyDown,
  moreTextareaProps,
  showSubmitButton,
  showCancelButton,
  submitLabel,
  cancelLabel,
  shortcutText,
  isSubmitting,
  isSubmitDisabled,
  onFieldSubmit,
  onCancel,
}: Props): JSX.Element {
  return (
    <Group gap="xs" align="start" wrap="wrap">
      <Textarea
        key={textareaKey}
        {...textareaInputProps}
        required={required}
        label={hideLabel ? undefined : label}
        style={{ width: inputWidth }}
        onKeyDown={onTextareaKeyDown}
        {...moreTextareaProps}
      />
      <TextareaFormActions
        formId={formId}
        asField={asField}
        showSubmitButton={showSubmitButton}
        showCancelButton={showCancelButton}
        submitLabel={submitLabel}
        cancelLabel={cancelLabel}
        shortcutText={shortcutText}
        isSubmitting={isSubmitting}
        isSubmitDisabled={isSubmitDisabled}
        onFieldSubmit={onFieldSubmit}
        onCancel={onCancel}
      />
    </Group>
  );
}
