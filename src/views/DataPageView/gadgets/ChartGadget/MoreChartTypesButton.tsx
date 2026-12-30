import { Trans } from "@lingui/react/macro";
import { Text, UnstyledButton } from "@mantine/core";
import { IconDots } from "@tabler/icons-react";
import css from "../GadgetSetup/GadgetSetup.module.css";
import type { ReactNode } from "react";

/** Opens the additional options in ChartDrawingSettings. */
export function MoreChartTypesButton({
  more,
  selected,
  setMore,
}: Readonly<{
  more: boolean;
  selected: boolean;
  setMore: (open: boolean) => void;
}>): ReactNode {
  return (
    <UnstyledButton
      className={css.tile}
      aria-expanded={more}
      aria-pressed={selected}
      onClick={() => {
        return setMore(!more);
      }}
    >
      <IconDots size={18} aria-hidden="true" />
      <Text size="xs">
        <Trans>More</Trans>
      </Text>
    </UnstyledButton>
  );
}
