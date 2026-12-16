import { Group, Textarea } from "@mantine/core";
import { TextareaFormActions } from "./TextareaFormActions";
import type { UseTextareaFormReturn } from "./useTextareaForm";
import type { TextareaProps } from "@mantine/core";

type ExtraTextareaProps = Omit<
  TextareaProps,
  "defaultValue" | "required" | "minLength" | "label" | "onSubmit"
>;

type Props = {
  required: boolean;
  label?: string;
  hideLabel: boolean;
  inputWidth?: number | string;
  validateOnChange: boolean;
  formState: UseTextareaFormReturn;
  showSubmitButton?: boolean;
  showCancelButton?: boolean;
  submitButtonLabel?: string;
  cancelButtonLabel?: string;
  isSubmitting?: boolean;
  disabledUntilDirty?: boolean;
  onCancel?: () => void;
} & ExtraTextareaProps;

/** Renders the textarea input and action buttons row for `TextareaForm`. */
export function TextareaFormContent({
  required,
  label,
  hideLabel,
  inputWidth,
  validateOnChange,
  formState,
  showSubmitButton,
  showCancelButton,
  submitButtonLabel,
  cancelButtonLabel,
  isSubmitting,
  disabledUntilDirty,
  onCancel,
  ...moreTextareaProps
}: Readonly<Props>): JSX.Element {
  return (
    <Group gap="xs" align="start" wrap="wrap">
      <Textarea
        key={formState.form.key("value")}
        {...formState.form.getInputProps("value")}
        required={required}
        label={hideLabel ? undefined : label}
        style={{ width: inputWidth }}
        onKeyDown={formState.onTextareaKeyDown}
        {...moreTextareaProps}
      />
      <TextareaFormActions
        validateOnChange={validateOnChange}
        formState={formState}
        showSubmitButton={showSubmitButton}
        showCancelButton={showCancelButton}
        submitButtonLabel={submitButtonLabel}
        cancelButtonLabel={cancelButtonLabel}
        isSubmitting={isSubmitting}
        disabledUntilDirty={disabledUntilDirty}
        onCancel={onCancel}
      />
    </Group>
  );
}
