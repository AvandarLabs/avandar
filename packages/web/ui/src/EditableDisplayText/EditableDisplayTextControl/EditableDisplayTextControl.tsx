import { Editable } from "@mantine/core";
import { clsx } from "clsx";
import { EditableDisplayTextField } from "../EditableDisplayTextField/EditableDisplayTextField";
import { EditableDisplayTextPreview } from "../EditableDisplayTextPreview/EditableDisplayTextPreview";
import { useEditableDisplayText } from "../useEditableDisplayText";
import classes from "./EditableDisplayTextControl.module.css";
import type { EditableDisplayTextProps } from "../EditableDisplayText.types";

type Props = Omit<EditableDisplayTextProps, "error"> & {
  errorId?: string;
};

/** Composes the field and resting preview for `EditableDisplayText`. */
export function EditableDisplayTextControl({
  value,
  onChange,
  onSave,
  onCancel,
  isSaving = false,
  disabled = false,
  name,
  emptyDisplayText,
  isSaveDisabled,
  textarea = false,
  errorId,
  className,
  ...boxProps
}: Readonly<Props>): JSX.Element {
  const editableProps = useEditableDisplayText({
    value,
    onChange,
    onSave,
    onCancel,
    isSaveDisabled,
    isSaving,
    disabled,
    textarea,
  });
  return (
    <Editable
      {...boxProps}
      {...editableProps}
      className={clsx(classes.editableDisplayTextControlRoot, className)}
    >
      <EditableDisplayTextField
        name={name}
        isTextarea={textarea}
        errorId={errorId}
      />
      <EditableDisplayTextPreview
        value={value}
        name={name}
        emptyDisplayText={emptyDisplayText}
        isTextarea={textarea}
      />
    </Editable>
  );
}
