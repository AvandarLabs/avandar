import { prop } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { Group, Text } from "@mantine/core";
import { IconFilterOff } from "@tabler/icons-react";
import { SkipActions } from "./SkipActions";
import css from "./SkippedFilterLine.module.css";
import { SkipReason } from "./SkipReason";
import type { SkippedFilterLineData } from "./SkippedFilterPresentation";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof SkipActions> & {
  line: SkippedFilterLineData;
  /** Only the author is told why, and can do something about it. */
  isAuthor: boolean;
  isMap: boolean;
};

/** One line that says which filters did not change the block. */
export function SkippedFilterLine({
  isAuthor,
  isMap,
  ...actionProps
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const { line } = actionProps;
  const names = new Intl.ListFormat(i18n.locale, {
    type: "disjunction",
  }).format(line.skipped.map(prop("label")));
  return (
    <Group gap={6} wrap="wrap" className={css.skippedFilterLine}>
      <IconFilterOff size={14} aria-hidden />
      <Text span inherit>
        {line.skipped[0]!.reason === "own_filter" ? (
          <Trans>Not filtered by the page's {names}.</Trans>
        ) : (
          <Trans>Not filtered by {names}.</Trans>
        )}
      </Text>
      {isAuthor ? (
        <>
          {" "}
          <Text span inherit>
            <SkipReason line={line} names={names} isMap={isMap} />
          </Text>
          <SkipActions {...actionProps} />
        </>
      ) : null}
    </Group>
  );
}
