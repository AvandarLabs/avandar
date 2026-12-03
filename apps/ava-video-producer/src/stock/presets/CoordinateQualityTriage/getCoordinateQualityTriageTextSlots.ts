import {
  getGeospatialLabelSlot,
  getGeospatialRawSlot,
  withGeospatialTextClearance,
} from "../geospatial/geospatialTextSlots";
import { getTriageClearanceRelations } from "./triageTextSlots/getTriageClearanceRelations";
import { getTriageRowTextSlots } from "./triageTextSlots/getTriageRowTextSlots";
import { getTriageSummaryTextSlots } from "./triageTextSlots/getTriageSummaryTextSlots";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./CoordinateQualityTriage.schema";

const ITEM = "coordinate-quality-triage";

/** Complete intrinsic text for triage preflight and checked drawing. */
export function getCoordinateQualityTriageTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): readonly TextSlot[] {
  const halfStroke =
    (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  const slots: TextSlot[] = [
    label(["copy", "context"], input.copy.context, 40, 34, 880, 16, 2),
    label(["copy", "before"], input.copy.before, 480, 78, 440, 14, 3),
    label(["copy", "after"], input.copy.after, 40, 78, 390, 14, 3),
    {
      ...label(
        ["labels", "plotted"],
        input.labels.plotted,
        40,
        132,
        290,
        14,
        3,
      ),
      availableBounds: { x: 0, y: 0, width: 390, height: 180 - halfStroke },
    },
    label(["labels", "total"], input.labels.total, 480, 553, 350, 12, 3),
    getGeospatialRawSlot(theme, {
      item: ITEM,
      slotId: "total",
      fieldPath: ["rows"],
      text: String(input.rows.length),
      x: 880,
      y: 553,
      width: 80,
      roleName: "body",
      inheritedFamily: true,
    }),
    ...getTriageSummaryTextSlots({ input, theme, halfStroke }),
    ...getTriageRowTextSlots({ input, theme, halfStroke }),
  ];
  return withGeospatialTextClearance(slots, getTriageClearanceRelations(input));
}
