import { getTextStyleFromTypeStyle } from "../../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getStockTextPaint } from "../../../primitives/stockTextSlots";
import {
  getConflictFrameTimeline,
  getConflictThemeMetrics,
  getConflictVerticalBands,
} from "../QualifyApparentConflictTextGeometry";
import {
  createConflictCenterBaseSlots,
  getConflictCenterSlots,
} from "./getConflictCenterSlots";
import { getConflictStatementSlots } from "./getConflictStatementSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  TextSlotIdentity,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../QualifyApparentConflict.schema";

function _isClassicSlot(slot: TextSlot): boolean {
  const style = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  return style.ok && style.value.profile === "classic";
}

function _toSlotIdentity(slot: TextSlot): TextSlotIdentity {
  return {
    item: slot.item,
    slotId: slot.slotId,
    fieldPath: slot.fieldPath,
    tokenPath: slot.tokenPath,
  };
}

function _getStatementBandGroups(statementSlots: readonly TextSlot[]): {
  leftClaimBands: ReturnType<typeof getConflictVerticalBands>;
  leftContextBands: ReturnType<typeof getConflictVerticalBands>;
  rightClaimBands: ReturnType<typeof getConflictVerticalBands>;
  rightContextBands: ReturnType<typeof getConflictVerticalBands>;
} {
  return {
    leftClaimBands: getConflictVerticalBands(statementSlots[0]),
    leftContextBands: getConflictVerticalBands(statementSlots[1]),
    rightClaimBands: getConflictVerticalBands(statementSlots[2]),
    rightContextBands: getConflictVerticalBands(statementSlots[3]),
  };
}

/**
 * Declares every painted text slot for `qualify-apparent-conflict` with exact
 * divider, horizontal-rule, joining-brace, and moving-statement bounds.
 *
 * Consumed by `qualifyApparentConflictContract` for Node preflight and checked
 * SVG rendering.
 */
export function getQualifyApparentConflictTextSlots(
  options: Readonly<{ input: Input; theme: ResolvedVideoTheme }>,
): TextSlot[] {
  const { input, theme } = options;
  const metrics = getConflictThemeMetrics(theme);
  const timeline = getConflictFrameTimeline(input, theme);
  const centerBase = createConflictCenterBaseSlots(input, theme);
  const markClassic = _isClassicSlot(centerBase.mark);
  const dataClassic = _isClassicSlot(centerBase.opening);
  const markLegacyIdentity =
    markClassic && !dataClassic ? _toSlotIdentity(centerBase.mark) : undefined;
  const statementSlots = getConflictStatementSlots({
    input,
    theme,
    metrics,
    timeline,
    markPaint: getStockTextPaint(centerBase.mark) ?? undefined,
    markLegacyIdentity,
    openingBands: getConflictVerticalBands(centerBase.opening),
    connectorBands: getConflictVerticalBands(centerBase.connector),
  });
  const dataLegacyNeighbors =
    !markClassic && dataClassic
      ? [centerBase.opening, ...statementSlots, centerBase.connector].map(
          _toSlotIdentity,
        )
      : [];
  const centerSlots = getConflictCenterSlots({
    base: centerBase,
    theme,
    metrics,
    timeline,
    statements: _getStatementBandGroups(statementSlots),
    dataLegacyNeighbors,
  });
  return [
    centerSlots[0],
    centerSlots[1],
    ...statementSlots,
    centerSlots[2],
    centerSlots[3],
  ];
}
