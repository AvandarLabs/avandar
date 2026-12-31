import { Text } from "@mantine/core";
import { clsx } from "clsx";
import css from "./FilterBar.module.css";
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
      className={clsx(css.value, isInUse && css.valueInUse)}
    >
      {text}
    </Text>
  );
}
