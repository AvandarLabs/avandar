import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { EditableDisplayTextEditor } from "./EditableDisplayTextEditor/EditableDisplayTextEditor";
import { EditableDisplayTextView } from "./EditableDisplayTextView/EditableDisplayTextView";
import { useEditableDisplayText } from "./useEditableDisplayText";
import type { EditableDisplayTextProps as Props } from "./EditableDisplayText.types";

/** Controlled inline text with display, save, and cancel states. */
export function EditableDisplayText(props: Props): JSX.Element {
  const {
    name,
    value,
    onChange,
    onSave: _onSave,
    onCancel: _onCancel,
    isSaving = false,
    disabled = false,
    emptyDisplayText,
    isSaveDisabled = false,
    displayTextProps,
    ...passThroughProps
  } = props;
  const i18n = useI18nMessages();
  const editState = useEditableDisplayText(props);

  if (editState.isEditing) {
    return (
      <EditableDisplayTextEditor
        name={name}
        value={value}
        onChange={onChange}
        onSaveClick={editState.onSaveClick}
        onCancelClick={editState.onCancelClick}
        isSaving={isSaving}
        disabled={disabled}
        isSaveDisabled={isSaveDisabled}
        passThroughProps={passThroughProps}
      />
    );
  }

  return (
    <EditableDisplayTextView
      name={name}
      value={value}
      emptyDisplayText={emptyDisplayText ?? i18n.empty}
      disabled={disabled}
      isTextarea={Boolean(passThroughProps.textarea)}
      displayTextProps={displayTextProps}
      onStartEditing={editState.onStartEditing}
    />
  );
}
