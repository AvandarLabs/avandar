import { Box } from "@mantine/core";
import css from "./NumberRangeTrack.module.css";
import type { ReactNode } from "react";

/** Renders the background range track inside `NumberRangeBar`. */
export function NumberRangeTrack(): ReactNode {
  return (
    <Box
      pos="absolute"
      top={20}
      left={0}
      right={0}
      h={4}
      bg="neutral.1"
      className={css.numberRangeTrack}
    />
  );
}
