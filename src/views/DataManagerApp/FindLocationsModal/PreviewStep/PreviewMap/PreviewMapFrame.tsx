import { Box } from "@mantine/core";
import css from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMapFrame.module.css";
import type { ReactNode, Ref } from "react";

type Props = Readonly<{
  ariaLabel?: string;
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
}>;

/**
 * Reserves the same space in `PreviewMapLazy` while loading as in
 * `PreviewMap` once the preview can be shown.
 */
export function PreviewMapFrame({
  ariaLabel,
  children,
  ref,
}: Props): JSX.Element {
  return (
    <Box
      ref={ref}
      className={css.previewMapFrame}
      role={ariaLabel === undefined ? undefined : "group"}
      aria-label={ariaLabel}
    >
      {children}
    </Box>
  );
}
