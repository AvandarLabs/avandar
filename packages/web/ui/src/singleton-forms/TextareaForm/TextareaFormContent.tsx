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
export function TextareaFormContent(props: Props): JSX.Element {
  return (
    <Group gap="xs" align="start" wrap="wrap">
      <Textarea
        key={props.textareaKey}
        {...props.textareaInputProps}
        required={props.required}
        label={props.hideLabel ? undefined : props.label}
        style={{ width: props.inputWidth }}
        onKeyDown={props.onTextareaKeyDown}
        {...props.moreTextareaProps}
      />
      <TextareaFormActions
        formId={props.formId}
        asField={props.asField}
        showSubmitButton={props.showSubmitButton}
        showCancelButton={props.showCancelButton}
        submitLabel={props.submitLabel}
        cancelLabel={props.cancelLabel}
        shortcutText={props.shortcutText}
        isSubmitting={props.isSubmitting}
        isSubmitDisabled={props.isSubmitDisabled}
        onFieldSubmit={props.onFieldSubmit}
        onCancel={props.onCancel}
      />
    </Group>
  );
}
