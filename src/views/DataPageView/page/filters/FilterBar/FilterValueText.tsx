import { Text } from "@mantine/core";
import css from "./FilterValueText.module.css";
import type { ReactNode } from "react";

/** What is chosen, on a chip. It keeps the direction of its own language. */
export function FilterValueText({
  text,
  isInUse,
}: Readonly<{ text: string; isInUse: boolean }>): ReactNode {
  return (
    <Text
      span
      inherit
      truncate
      dir="auto"
      fw={500}
      className={css.filterValueText}
      data-active-filter-value={isInUse || undefined}
    >
      {text}
    </Text>
  );
}
