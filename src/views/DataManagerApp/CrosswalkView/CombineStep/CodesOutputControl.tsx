import { Trans, useLingui } from "@lingui/react/macro";
import { SegmentedControl, Stack, Text } from "@mantine/core";
import { useId } from "react";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type {
  CrosswalkAction,
  CrosswalkContext,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { Dispatch, ReactNode } from "react";

type Props = {
  draft: CrosswalkDraft.T;
  context: CrosswalkContext;
  dispatch: Dispatch<CrosswalkAction>;
};

/** Control choosing whether governed columns output labels or codes. */
export function CodesOutputControl({
  draft,
  context,
  dispatch,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const labelId = useId();
  if (
    !draft.columns.some((column) => {
      return column.entryId !== undefined;
    })
  ) {
    return null;
  }
  return (
    <Stack gap={6} align="flex-start">
      <Text id={labelId} size="sm" fw={500}>
        <Trans>Columns with a dictionary come out as</Trans>
      </Text>
      <SegmentedControl
        size="xs"
        aria-labelledby={labelId}
        value={draft.codesOutputAs}
        data={[
          { value: "labels", label: t`Target values` },
          { value: "codes", label: t`Source values` },
        ]}
        onChange={(value) => {
          const codesOutputAs = value === "codes" ? "codes" : "labels";
          dispatch({
            type: "settings_changed",
            changes: { codesOutputAs },
            context,
          });
        }}
      />
    </Stack>
  );
}
