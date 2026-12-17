import { Editable, VisuallyHidden } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { TruncatedText } from "../text/TruncatedText";
import classes from "./EditableDisplayText.module.css";
import type { EditableDisplayTextProps } from "./EditableDisplayText.types";

type PreviewProp = "value" | "name" | "emptyDisplayText";

type Props = Pick<EditableDisplayTextProps, PreviewProp> & {
  isTextarea: boolean;
};

/**
 * The resting text of `EditableDisplayText`. A single-line value that does not
 * fit ends in an ellipsis and shows in full on hover. Screen readers hear the
 * value followed by "Edit {name}", so the text announces both what it says and
 * that it can be edited.
 */
export function EditableDisplayTextPreview({
  value,
  name,
  emptyDisplayText,
  isTextarea,
}: Readonly<Props>): JSX.Element {
  const i18n = useI18nMessages();
  const shownText =
    value.length === 0 ? (emptyDisplayText ?? i18n.empty) : value;
  return (
    <Editable.Preview className={classes.preview}>
      {isTextarea ? (
        shownText
      ) : (
        <TruncatedText inherit>{shownText}</TruncatedText>
      )}
      {name ? <VisuallyHidden>{i18n.editNamed(name)}</VisuallyHidden> : null}
    </Editable.Preview>
  );
}
