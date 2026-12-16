import { FloatingIndicator } from "@mantine/core";
import classes from "./Tabs.module.css";

const UNDERLINE_INDICATOR_STYLE = {
  position: "absolute" as const,
  top: "2px",
  borderBottom: "2px solid var(--mantine-color-primary-6)",
};

type Props = {
  indicatorRemountKey: number;
  target: HTMLButtonElement | null;
  parent: HTMLDivElement | null;
  isFloating: boolean;
};

/** Renders the animated active tab indicator inside `TabsList`. */
export function TabsActiveIndicator({
  indicatorRemountKey,
  target,
  parent,
  isFloating,
}: Props): JSX.Element {
  return (
    <FloatingIndicator
      key={indicatorRemountKey}
      target={target}
      parent={parent}
      data-testid="tabs-active-indicator"
      className={isFloating ? classes.indicator : undefined}
      style={isFloating ? undefined : UNDERLINE_INDICATOR_STYLE}
    />
  );
}
