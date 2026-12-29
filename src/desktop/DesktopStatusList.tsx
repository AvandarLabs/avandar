import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text, Title } from "@mantine/core";
import { clsx } from "clsx";
import css from "./DesktopStart.module.css";
import type {
  HostParts,
  Part,
  PartState,
} from "$/platform/ipc/contracts/HostContracts";
import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode } from "react";

type Props = {
  parts: HostParts;
};

const PARTS_ORDER: readonly Part[] = ["session", "database", "query"];

const PART_LABELS: Record<Part, MessageDescriptor> = {
  session: msg`Account session`,
  database: msg`Local storage`,
  query: msg`Local query engine`,
};

const PART_STATE_LABELS: Record<PartState, MessageDescriptor> = {
  inactive: msg`Not started`,
  starting: msg`Starting`,
  ready: msg`Ready`,
  failed: msg`Needs attention`,
};

function _getStatusDotClass(state: PartState): string {
  if (state === "ready") {
    return clsx(css.statusDot, css["statusDot--ready"]);
  }
  if (state === "failed") {
    return clsx(css.statusDot, css["statusDot--failed"]);
  }
  if (state === "starting") {
    return clsx(css.statusDot, css["statusDot--starting"]);
  }
  return clsx(css.statusDot);
}

/**
 * Displays the hairline-divided local desktop readiness rows for each native
 * subsystem. Rendered by `DesktopStart`.
 */
export function DesktopStatusList({ parts }: Props): ReactNode {
  const { i18n } = useLingui();

  return (
    <Stack gap="xs">
      <Title order={2} size="sm" fw={500} c="dimmed">
        <Trans>Local desktop status</Trans>
      </Title>
      <ul className={css.statusPanel}>
        {PARTS_ORDER.map((part) => {
          const state = parts[part];
          return (
            <li key={part} className={css.statusRow}>
              <Text size="sm" fw={500}>
                {i18n._(PART_LABELS[part])}
              </Text>
              <span className={css.statusValue}>
                <span
                  aria-hidden="true"
                  className={_getStatusDotClass(state)}
                />
                <Text size="sm" c="dimmed">
                  {i18n._(PART_STATE_LABELS[state])}
                </Text>
              </span>
            </li>
          );
        })}
      </ul>
    </Stack>
  );
}
