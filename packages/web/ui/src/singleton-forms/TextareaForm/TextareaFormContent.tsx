import { Group, Textarea } from "@mantine/core";
import { TextareaFormActions } from "./TextareaFormActions";
import type { useTextareaForm } from "./useTextareaForm";
import type { TextareaProps } from "@mantine/core";
import type { ComponentProps, KeyboardEventHandler } from "react";

type TextareaInputProps = ReturnType<
  ReturnType<typeof useTextareaForm>["form"]["getInputProps"]
>;

type Props = {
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
  actions: ComponentProps<typeof TextareaFormActions>;
};

/** Renders the textarea input and action buttons row for `TextareaForm`. */
export function TextareaFormContent(props: Readonly<Props>): JSX.Element {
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
      <TextareaFormActions {...props.actions} />
    </Group>
  );
}
