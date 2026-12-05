import { useLingui } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import { RICH_TEXT_MAX_TEXT_LENGTH } from "$/models/RichTextDocument/RichTextDocument";
import classes from "@/components/RichText/RichTextComposer/RichTextComposer.module.css";
import { RichTextComposerToolbar } from "@/components/RichText/RichTextComposer/RichTextComposerToolbar";
import type { Editor } from "@tiptap/core";
import type { ReactNode } from "react";

/** Show the character counter once the text is this close to the limit. */
const COUNTER_THRESHOLD = RICH_TEXT_MAX_TEXT_LENGTH - 1000;

type Props = {
  editor: Editor;
  hasWorkspace: boolean;
  isSaving: boolean;
  isSubmitting: boolean;
  isSubmitDisabled: boolean;
  plainTextLength: number;
  isOverLimit: boolean;
  submitLabel: ReactNode;
  onCancel?: () => void;
  onSubmitClick: () => void;
};

/** Footer band with toolbar, character counter, and submit/cancel buttons. */
export function RichTextComposerFooter(props: Readonly<Props>): ReactNode {
  const { plainTextLength } = props;
  const { t } = useLingui();
  const showCounter = plainTextLength >= COUNTER_THRESHOLD;

  return (
    <div className={classes.footer}>
      <RichTextComposerToolbar
        editor={props.editor}
        isSaving={props.isSaving}
        hasWorkspace={props.hasWorkspace}
      />
      {showCounter ? (
        <Text
          size="xs"
          c={props.isOverLimit ? "danger" : "dimmed"}
          className={classes.counter}
        >
          {t`${plainTextLength} of ${RICH_TEXT_MAX_TEXT_LENGTH} characters`}
        </Text>
      ) : null}
      <Group gap="xs" ml={showCounter ? 0 : "auto"}>
        {props.onCancel ? (
          <Button variant="default" size="compact-sm" onClick={props.onCancel}>
            {t`Cancel`}
          </Button>
        ) : null}
        <Button
          size="compact-sm"
          loading={props.isSubmitting || props.isSaving}
          disabled={props.isSubmitDisabled}
          onClick={props.onSubmitClick}
        >
          {props.submitLabel}
        </Button>
      </Group>
    </div>
  );
}
