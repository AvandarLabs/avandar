import { Editable, VisuallyHidden } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { TruncatedText } from "../../text/TruncatedText";
import classes from "./EditableDisplayTextPreview.module.css";
import type { EditableDisplayTextProps } from "../EditableDisplayText.types";

type Props = Pick<
  EditableDisplayTextProps,
  "value" | "name" | "emptyDisplayText"
> & {
  isTextarea: boolean;
};

/**
 * The resting text of `EditableDisplayTextControl`. A single-line value that
 * does not fit ends in an ellipsis and shows in full on hover. Screen readers
 * hear the value followed by "Edit {name}", so the text announces both what
 * it says and that it can be edited.
 */
export function EditableDisplayTextPreview({
  value,
  name,
  emptyDisplayText,
  isTextarea,
}: Readonly<Props>): JSX.Element {
  const i18n = useI18nMessages();
  const isEmpty = value.trim().length === 0;
  const shownText = isEmpty ? (emptyDisplayText ?? i18n.empty) : value;
  return (
    <Editable.Preview
      className={classes.editableDisplayTextPreview}
      data-empty={isEmpty || undefined}
    >
      {isTextarea ? (
        shownText
      ) : (
        <TruncatedText inherit>{shownText}</TruncatedText>
      )}
      {name ? <VisuallyHidden>{i18n.editNamed(name)}</VisuallyHidden> : null}
    </Editable.Preview>
  );
}
