import { useLingui } from "@lingui/react/macro";
import { VisuallyHidden } from "@mantine/core";
import type { CombiningProgressCount } from "@/views/DataManagerApp/CrosswalkView/CombineStep/useCombiningProgress/useCombiningProgress";
import type { ReactNode } from "react";

/** How often, in percent of the datasets read, the count is announced. */
const ANNOUNCE_STEP_PERCENT = 10;

type Props = {
  progress: CombiningProgressCount;
};

/**
 * Tells a screen reader how far the read has got, in steps of 10 percent,
 * so it hears about ten updates however many datasets are stacked. The
 * visible count changes with every dataset.
 */
export function CombinedReadingAnnouncement({
  progress,
}: Readonly<Props>): ReactNode {
  const { i18n, t } = useLingui();
  const stepCount =
    progress.totalCount === 0
      ? 0
      : Math.floor(
          (progress.readCount / progress.totalCount) *
            (100 / ANNOUNCE_STEP_PERCENT),
        );
  const percentLabel = i18n.number(stepCount * ANNOUNCE_STEP_PERCENT);
  return (
    <VisuallyHidden role="status">
      {t`${percentLabel}% of the datasets read`}
    </VisuallyHidden>
  );
}
