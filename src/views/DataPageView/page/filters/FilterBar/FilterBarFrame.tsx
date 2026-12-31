import { useLingui } from "@lingui/react/macro";
import { Box, VisuallyHidden } from "@mantine/core";
import css from "./FilterBarFrame.module.css";
import { useStickyBar } from "./useStickyBar";
import type { ReactNode } from "react";

type Props = {
  hasFilters: boolean;

  /** True while only some lines of chips are shown. */
  isLimited: boolean;

  /** What is said aloud about the last thing done to the filters. */
  announcement: string;
  children: ReactNode;
};

/** The bar itself, which stays in sight while its page scrolls. */
export function FilterBarFrame({
  hasFilters,
  isLimited,
  announcement,
  children,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { markRef, barRef, isStuck } = useStickyBar({ isEnabled: hasFilters });
  return (
    <>
      <div ref={markRef} className={css.filterBarMarker} />
      <Box
        ref={barRef}
        className={css.filterBarFrame}
        role={hasFilters ? "group" : undefined}
        aria-label={hasFilters ? t`Page filters` : undefined}
        data-sticky={hasFilters || undefined}
        data-stuck={(hasFilters && isStuck) || undefined}
        data-page-filter-bar
        data-limited={isLimited || undefined}
      >
        {children}
        {hasFilters ? (
          <VisuallyHidden role="status">{announcement}</VisuallyHidden>
        ) : null}
      </Box>
    </>
  );
}
