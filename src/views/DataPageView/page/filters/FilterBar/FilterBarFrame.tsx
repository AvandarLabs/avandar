import { useLingui } from "@lingui/react/macro";
import { Box, VisuallyHidden } from "@mantine/core";
import { useRef, type PointerEvent, type ReactNode } from "react";
import css from "./FilterBarFrame.module.css";
import { useStickyBar } from "./useStickyBar";

type Props = {
  hasFilters: boolean;

  /** True while only some lines of chips are shown. */
  isLimited: boolean;

  /** What is said aloud about the last thing done to the filters. */
  announcement: string;
  onFocusChange?: (focused: boolean) => void;
  children: ReactNode;
};

/** Tracks pointer focus until keyboard input resumes in FilterBarFrame. */
function usePointerFocus(onFocusChange: Props["onFocusChange"]) {
  const pressed = useRef(false);
  const captureHandlers = {
    onPointerDownCapture(event: PointerEvent<HTMLElement>) {
      pressed.current ||= event.currentTarget.contains(event.target as Node);
    },
    onKeyDownCapture() {
      pressed.current = false;
    },
    onFocusCapture() {
      onFocusChange?.(true);
    },
  };
  return { pressed, captureHandlers };
}

/** The bar itself, which stays in sight while its page scrolls. */
export function FilterBarFrame({
  hasFilters,
  isLimited,
  announcement,
  onFocusChange,
  children,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { pressed, captureHandlers } = usePointerFocus(onFocusChange);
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
        {...captureHandlers}
        onBlurCapture={(event) => {
          const nextTarget = event.relatedTarget;
          if (
            nextTarget instanceof Element &&
            (event.currentTarget.contains(nextTarget) ||
              nextTarget.closest("[data-filter-popover]"))
          ) {
            return;
          }
          if (nextTarget || !pressed.current) {
            onFocusChange?.(false);
          }
        }}
      >
        {children}
        {hasFilters ? (
          <VisuallyHidden role="status">{announcement}</VisuallyHidden>
        ) : null}
      </Box>
    </>
  );
}
