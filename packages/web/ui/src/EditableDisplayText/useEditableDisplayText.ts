import { useRef } from "react";
import type { EditableDisplayTextProps } from "./EditableDisplayText.types";

type Params = Pick<
  EditableDisplayTextProps,
  | "value"
  | "onChange"
  | "onSave"
  | "onCancel"
  | "isSaveDisabled"
  | "isSaving"
  | "disabled"
  | "textarea"
>;

type EditableControlProps = {
  value: string;
  onChange: (value: string) => void;
  onEditingChange: (isEditing: boolean) => void;
  onValueCommit: (committedValue: string) => void;
  onValueRevert: () => void;
  disabled: boolean;
  readOnly: boolean;
  multiline: boolean;
  autosize: boolean;
  selectOnFocus: boolean;
};

/**
 * Handles save and cancel callbacks for `EditableDisplayTextControl`.
 * An unchanged commit counts as a cancel, and so does a commit while
 * `isSaveDisabled` is set, which restores the value from when editing started.
 */
export function useEditableDisplayText({
  value,
  onChange,
  onSave,
  onCancel,
  isSaveDisabled = false,
  isSaving = false,
  disabled = false,
  textarea = false,
}: Readonly<Params>): EditableControlProps {
  const valueAtEditStartRef = useRef(value);

  const onEditingChange = (isEditing: boolean): void => {
    if (isEditing) {
      valueAtEditStartRef.current = value;
    }
  };

  const onValueCommit = (committedValue: string): void => {
    const valueAtEditStart = valueAtEditStartRef.current;
    if (committedValue === valueAtEditStart) {
      onCancel?.();
      return;
    }
    if (isSaveDisabled) {
      onChange(valueAtEditStart);
      onCancel?.();
      return;
    }
    onSave(committedValue, valueAtEditStart);
  };

  const onValueRevert = (): void => {
    onCancel?.();
  };

  return {
    value,
    onChange,
    onEditingChange,
    onValueCommit,
    onValueRevert,
    disabled,
    readOnly: isSaving,
    multiline: textarea,
    autosize: textarea,
    selectOnFocus: !textarea,
  };
}
