import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BACKFILL_CUES } from "../backfillCues.constants";
import { getCardLayoutFromWords } from "./getCardLayoutFromWords";
import { ReportingTab } from "./ReportingTab";
import { SnapshotCard } from "./SnapshotCard";
import type { Input } from "../SurveillanceReportingBackfill.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** Both snapshots. The revised total is only told once all reports are in. */
export function SnapshotCards({
  input: { copy, snapshots, records },
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("xs");
  const words = [
    { title: copy.earlier, cutoff: snapshots[0].label },
    { title: copy.revised, cutoff: snapshots[1].label },
  ];
  const layout = getCardLayoutFromWords({ role, themeSize, words });
  return (
    <g>
      <SnapshotCard
        id="earlier"
        index={0}
        {...{ layout, words: words[0] }}
        total={records.filter(propEq("firstSnapshot", 0)).length}
      />
      <SnapshotCard
        id="revised"
        index={1}
        {...{ layout, words: words[1] }}
        total={frame < BACKFILL_CUES.revisedTotal ? undefined : records.length}
      />
      <ReportingTab {...{ frame, accent }} />
    </g>
  );
}
