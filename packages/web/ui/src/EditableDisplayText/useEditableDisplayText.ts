import { useState } from "react";

type UseEditableDisplayTextParams = {
  value: string;
  disabled?: boolean;
  isSaving?: boolean;
  isSaveDisabled?: boolean;
  onSave: (value: string) => void;
  onCancel?: () => void;
};

type UseEditableDisplayTextReturn = {
  isEditing: boolean;
  onStartEditing: () => void;
  onCancelClick: () => void;
  onSaveClick: () => void;
};

/** Manages inline edit mode transitions for `EditableDisplayText`. */
export function useEditableDisplayText({
  value,
  disabled = false,
  isSaving = false,
  isSaveDisabled = false,
  onSave,
  onCancel,
}: UseEditableDisplayTextParams): UseEditableDisplayTextReturn {
  const [isEditing, setIsEditing] = useState(false);

  const onStartEditing = (): void => {
    if (!disabled) {
      setIsEditing(true);
    }
  };

  const onCancelClick = (): void => {
    if (!disabled && !isSaving) {
      onCancel?.();
      setIsEditing(false);
    }
  };

  const onSaveClick = (): void => {
    if (!disabled && !isSaving && !isSaveDisabled) {
      onSave(value);
      setIsEditing(false);
    }
  };

  return { isEditing, onStartEditing, onCancelClick, onSaveClick };
}
