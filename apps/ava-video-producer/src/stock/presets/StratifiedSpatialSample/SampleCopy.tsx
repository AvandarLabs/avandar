import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SampleSummaryCount } from "./SampleSummaryCount";
import { StratifiedCheckedLabel } from "./StratifiedCheckedLabel";
import type { Input } from "./StratifiedSpatialSample.schema";
import type { ReactNode } from "react";

const COUNT_FRAMES = 28;
const SUMMARY_COUNT_IDS = [
  "counts.selected",
  "counts.eligible",
  "counts.unsampled",
] as const;

type Props = { input: Input; frame: number };

/** Captions and aggregate quantities retain the eligible sampling frame. */
export function SampleCopy({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const selectedCount = input.selectedSiteIds.length;
  const eligibleCount = input.sites.length;
  const totals = [selectedCount, eligibleCount, eligibleCount - selectedCount];
  return (
    <g>
      <g>
        <StratifiedCheckedLabel slotId="copy.context" />
        <StratifiedCheckedLabel slotId="copy.selected" />
        <StratifiedCheckedLabel slotId="copy.eligible" />
        <StratifiedCheckedLabel slotId="copy.unsampled" />
        <StratifiedCheckedLabel slotId="copy.unit" />
      </g>
      {totals.map((quantity, index) => {
        const countAt = 108 + index * motion.stagger.list;
        const displayedQuantity = motion.count(
          frame,
          countAt,
          quantity,
          motion.scale(COUNT_FRAMES),
        );
        return (
          <g
            key={SUMMARY_COUNT_IDS[index]}
            opacity={motion.ramp(
              frame,
              countAt,
              motion.panel,
              motion.reveal.easing,
            )}
          >
            <SampleSummaryCount
              slotId={SUMMARY_COUNT_IDS[index]}
              displayedQuantity={displayedQuantity}
            />
          </g>
        );
      })}
    </g>
  );
}
