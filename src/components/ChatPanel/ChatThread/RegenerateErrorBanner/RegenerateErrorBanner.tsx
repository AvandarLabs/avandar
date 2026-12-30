import { useAui, useThread } from "@assistant-ui/react";
import { prop } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { ChatActionRecord } from "@/components/ChatPanel/ChatActionRecord/ChatActionRecord";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import { useQueryErrorExplanation } from "@/views/DataExplorerApp/useQueryErrorExplanation/useQueryErrorExplanation";
import css from "./RegenerateErrorBanner.module.css";

function _submitRegeneratePrompt(options: {
  dispatch: ReturnType<typeof DataExplorerStateManager.useDispatch>;
  aui: ReturnType<typeof useAui>;
  text: string;
}): void {
  const { dispatch, aui, text } = options;
  // Clear the error optimistically so the banner closes after one click. If
  // the regenerated SQL also fails, useDataQuery sets it again.
  dispatch.setLastQueryError(undefined);
  aui.thread().append({
    role: "user",
    content: [{ type: "text", text }],
    metadata: ChatActionRecord.toMetadata({
      version: 1,
      kind: "fix-failed-query",
    }),
  });
}

/**
 * Sits above the composer and only renders when the most recent SQL turn
 * failed at runtime. It explains the failure in plain language. One click
 * sends a fix-it prompt to the thread; the backend already receives the prior
 * SQL and the raw error via `ChatPageContext`, so the model has everything it
 * needs to repair the query.
 *
 * One retry only: the banner clears the error optimistically so it doesn't
 * loop on the same failure. If the regenerated SQL also fails, the banner
 * reappears with the new error, but the action is deliberately the user's
 * decision each time rather than an automatic retry.
 */
export function RegenerateErrorBanner(): React.ReactNode {
  const { lastQueryError, rawSql } = DataExplorerStateManager.useState();
  const dispatch = DataExplorerStateManager.useDispatch();
  const aui = useAui();
  const isRunning = useThread(prop("isRunning"));
  const { t } = useLingui();
  const explanation = useQueryErrorExplanation(lastQueryError);

  if (!lastQueryError || !rawSql) {
    return null;
  }

  const promptText = t`That query failed. Please fix the SQL and try again.`;
  return (
    <Stack gap="xs" px="md" py="sm" bg="danger.0" className={css.root}>
      <Group gap="xs" wrap="nowrap" align="flex-start">
        <IconAlertTriangle
          size={16}
          color="var(--mantine-color-danger-7)"
          className={css.icon}
        />
        <Stack gap={2} className={css.messageColumn}>
          <Text size="xs" fw={600} c="danger.9">
            <Trans>Something went wrong with your results</Trans>
          </Text>
          <Text size="xs" c="neutral.7" className={css.errorText}>
            {explanation}
          </Text>
        </Stack>
      </Group>
      <Group justify="flex-end">
        <Button
          size="compact-xs"
          variant="filled"
          color="danger"
          disabled={isRunning}
          onClick={() => {
            _submitRegeneratePrompt({ dispatch, aui, text: promptText });
          }}
        >
          <Trans>Fix the error</Trans>
        </Button>
      </Group>
    </Stack>
  );
}
