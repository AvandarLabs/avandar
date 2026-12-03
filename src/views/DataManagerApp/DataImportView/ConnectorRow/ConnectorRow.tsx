import { Box, Collapse, Stack, Text } from "@mantine/core";
import { useId } from "react";
import {
  ANIMATION_DURATION_MS,
  ANIMATION_EASING,
} from "@/config/Theme/AnimationTheme/AnimationTheme";
import css from "@/views/DataManagerApp/DataImportView/ConnectorRow/ConnectorRow.module.css";
import type { ReactNode } from "react";

type Props = {
  /** The service's mark, drawn at 20px from the shared icon set. */
  icon: ReactNode;

  /** The service's own name. */
  name: ReactNode;

  /**
   * What connecting gets the user, or the account currently connected. One
   * line either way.
   */
  status: ReactNode;

  /** The control or control cluster that advances or folds the connection. */
  action: ReactNode;

  /**
   * Optional collapsible panel revealed inside the row's hairline frame when
   * expanded, turning the row into an accordion without adding a second box.
   */
  children?: ReactNode;

  /** Whether `children` is expanded. Ignored when `children` is omitted. */
  isExpanded?: boolean;

  /**
   * DOM id placed on the persistent disclosure wrapper so a toggle's
   * `aria-controls` always points at an element, even under reduced motion.
   */
  panelId?: string;
};

/**
 * One external source a workspace can import from: what it is, where it
 * stands, the action to take next, and an optional collapsible panel for
 * connectors that collect credentials or pick sub-resources inline.
 *
 * The row is the unit a connectors list is built from, so adding a second
 * service is adding a row rather than inventing a second layout.
 */
export function ConnectorRow({
  icon,
  name,
  status,
  action,
  children,
  isExpanded = false,
  panelId,
}: Readonly<Props>): ReactNode {
  const nameId = useId();

  return (
    <div className={css.connectorRow}>
      <div className={css.connectorRowHeader}>
        <span className={css.connectorRowIcon}>{icon}</span>
        <Stack gap={0} className={css.connectorRowText}>
          <Text id={nameId} size="sm" fw={500}>
            {name}
          </Text>
          <Text size="xs" c="dimmed">
            {status}
          </Text>
        </Stack>
        <div className={css.connectorRowAction}>{action}</div>
      </div>

      {children !== undefined ? (
        <Box
          id={panelId}
          role={isExpanded ? "region" : undefined}
          aria-labelledby={isExpanded ? nameId : undefined}
        >
          <Collapse
            expanded={isExpanded}
            transitionDuration={ANIMATION_DURATION_MS.normal}
            transitionTimingFunction={ANIMATION_EASING.out}
          >
            <div className={css.connectorRowPanel}>{children}</div>
          </Collapse>
        </Box>
      ) : null}
    </div>
  );
}
