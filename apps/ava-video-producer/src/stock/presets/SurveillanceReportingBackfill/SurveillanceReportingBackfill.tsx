import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BackfillChart } from "./BackfillChart";
import { ReportingTab } from "./ReportingTab";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SurveillanceReportingBackfill.schema";
import type { ReactNode } from "react";

const BACKFILL_CAPTION_FITS = [
  { slotId: "copy.context", fieldPath: ["copy", "context"] },
  { slotId: "copy.earlier", fieldPath: ["copy", "earlier"] },
  { slotId: "copy.revised", fieldPath: ["copy", "revised"] },
  { slotId: "snapshots.0.label", fieldPath: ["snapshots", 0, "label"] },
  { slotId: "snapshots.1.label", fieldPath: ["snapshots", 1, "label"] },
  { slotId: "earlierCount", fieldPath: ["records"] },
  { slotId: "revisedCount", fieldPath: ["records"] },
  { slotId: "copy.newReports", fieldPath: ["copy", "newReports"] },
  { slotId: "copy.axis", fieldPath: ["copy", "axis"] },
  { slotId: "copy.unit", fieldPath: ["copy", "unit"] },
];
/** Explicit authored scene props. */
export type Props = GraphicProps & { input: Input };

function _getRecordFits(index: number) {
  return [
    { slotId: `records.${index}.index`, fieldPath: ["records", index] },
    {
      slotId: `records.${index}.label`,
      fieldPath: ["records", index, "label"],
    },
  ];
}

function _getCaptionLabels({
  input,
  earlier,
}: Readonly<{ input: Input; earlier: number }>): Parameters<
  typeof LabelSlots
>[0]["labels"] {
  return [
    [input.copy.context, 60, 30, 840, 16, 2],
    [input.copy.earlier, 60, 68, 400, 14, 3],
    [input.copy.revised, 500, 68, 400, 14, 3],
    [input.snapshots[0].label, 60, 127, 400, 14, 3],
    [input.snapshots[1].label, 500, 127, 400, 14, 3],
    [String(earlier), 60, 190, 100, 18, 1],
    [String(input.records.length), 500, 190, 100, 18, 1],
    [input.copy.newReports, 60, 225, 560, 12, 2],
    [input.copy.axis, 60, 575, 560, 12, 2],
    [input.copy.unit, 670, 548, 230, 12, 4],
  ];
}
/**
 * SurveillanceReportingBackfill renders the supplied quantities and explicit
 * timeline.
 */
export function SurveillanceReportingBackfill({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const earlier = input.records.filter(propEq("firstSnapshot", 0)).length;
  return (
    <g data-earlier-total={earlier} data-revised-total={input.records.length}>
      <LabelSlots
        fits={BACKFILL_CAPTION_FITS}
        labels={_getCaptionLabels({ input, earlier })}
      />
      <ReportingTab frame={frame} accent={accent} />
      <BackfillChart input={input} frame={frame} accent={accent} />
      {input.records.map((record, index) => {
        return (
          <LabelSlots
            fits={_getRecordFits(index)}
            key={record.id}
            labels={[
              [String(index + 1), 600, 190 + index * 28, 24, 12, 1],
              [record.label, 630, 190 + index * 28, 280, 12, 1],
            ]}
          />
        );
      })}
    </g>
  );
}
