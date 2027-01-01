import { Box } from "@mantine/core";
import css from "./PageNoticeBand.module.css";
import type { ReactNode, Ref } from "react";

type Props = {
  bandRef: Ref<HTMLDivElement>;
  children: ReactNode;
};

/** Gives the conflict and edit refusal notices a focusable status band. */
export function PageNoticeBand({
  bandRef,
  children,
}: Readonly<Props>): ReactNode {
  return (
    <Box
      ref={bandRef}
      className={css.pageNoticeBand}
      tabIndex={-1}
      role="alert"
    >
      {children}
    </Box>
  );
}
