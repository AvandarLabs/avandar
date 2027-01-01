import { Box } from "@mantine/core";
import css from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMapFrame.module.css";
import type { ReactNode } from "react";

type Props = Readonly<{
  ariaLabel?: string;
  children?: ReactNode;
}>;

/**
 * Reserves the same space in `PreviewMapLazy` while loading as in
 * `PreviewMap` once the preview can be shown.
 */
export function PreviewMapFrame({ ariaLabel, children }: Props): JSX.Element {
  return (
    <Box
      className={css.previewMapFrame}
      role={ariaLabel === undefined ? undefined : "group"}
      aria-label={ariaLabel}
    >
      {children}
    </Box>
  );
}
