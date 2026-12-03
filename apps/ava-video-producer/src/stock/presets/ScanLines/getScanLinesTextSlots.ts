import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import {
  getEyebrowTextSlot,
  getPillTextSlot,
} from "../../graphics-common/getSharedGraphicTextSlots";
import { getCodeTextSlot } from "../legacy/getCodeTextSlot";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { ScanLinesInput } from "./ScanLines.schema";

/** Every scanning label. Checks, beams and placeholders have no text. */
export function getScanLinesTextSlots({
  input,
  theme,
}: StockTextSlotContext<ScanLinesInput>): readonly SingleLineTextSlot[] {
  const copy = getScanLinesStaticSlots(theme);
  return [
    copy.heading,
    copy.pill,
    ...input.fields.map((text, index) => {
      return getScanLinesFieldSlot({
        text,
        index,
        theme,
        isLast: index === input.fields.length - 1,
      });
    }),
    copy.inspect,
    copy.verify,
  ];
}
/** Static descriptors and header clearance shared by ScanLines layers. */
export function getScanLinesStaticSlots(theme: ResolvedVideoTheme): Readonly<{
  heading: SingleLineTextSlot;
  pill: SingleLineTextSlot;
  inspect: SingleLineTextSlot;
  verify: SingleLineTextSlot;
}> {
  const copy = LEGACY_DISPLAY_COPY["scan-lines"];
  const pill = getPillTextSlot({
    theme,
    x: 744,
    y: 44,
    width: 152,
    text: getStockDisplayCopyFromDescriptor({ descriptor: copy.sampleRecords }),
    identity: {
      ..._getIdentity("sampleRecords"),
      tokenPath: "text.graphic.pill",
    },
  });
  const heading = getEyebrowTextSlot({
    theme,
    text: getStockDisplayCopyFromDescriptor({ descriptor: copy.scanningPass }),
    identity: {
      ..._getIdentity("scanningPass"),
      tokenPath: "text.graphic.eyebrow",
    },
    availableBounds: {
      x: 0,
      y: 0,
      width: 744 - (theme.components.Pill.strokeAlpha > 0 ? 0.5 : 0),
      height: 142,
    },
  });
  return {
    heading: { ...heading, unsupportedGeometry: pill.unsupportedGeometry },
    pill,
    inspect: _getFooterSlot(theme, "inspect"),
    verify: _getFooterSlot(theme, "verify"),
  };
}
function _getIdentity(field: string) {
  return {
    item: "scan-lines",
    slotId: `displayCopy.${field}`,
    fieldPath: ["displayCopy", field],
  };
}
function _getFooterSlot(
  theme: ResolvedVideoTheme,
  field: "inspect" | "verify",
): SingleLineTextSlot {
  return getCodeTextSlot({
    ..._getIdentity(field),
    theme,
    roleName: "meta",
    text: getStockDisplayCopyFromDescriptor({
      descriptor: LEGACY_DISPLAY_COPY["scan-lines"][field],
    }),
    x: field === "inspect" ? 153 : 844,
    y: 535,
    anchor: field === "inspect" ? "start" : "end",
    width: 345.5,
    availableBounds: {
      x: field === "inspect" ? 153 : 498.5,
      y: 486,
      width: 345.5,
      height: 114,
    },
    classicValidation: { policy: "unbounded" },
  });
}
/** Row label baseline and clearance to the first placeholder's round cap. */
export function getScanLinesFieldSlot(
  options: ScanFieldOptions,
): SingleLineTextSlot {
  const { text, index, theme } = options;
  return getCodeTextSlot({
    item: "scan-lines",
    slotId: `fields.${index}`,
    fieldPath: ["fields", index],
    text,
    theme,
    roleName: "field",
    size: "xl",
    x: 184,
    y: getScanLinesRowY(index) + 9,
    width: 220,
    availableBounds: _getFieldBounds(options),
    classicReference: { fontId: "courier", fontSize: 18 },
    unsupportedGeometry:
      theme.semantic.sketch.box.roughness ||
      theme.semantic.sketch.shape.roughness
        ? "rough-pill"
        : undefined,
  });
}
function _getFieldBounds({ index, theme, isLast }: ScanFieldOptions) {
  const y = getScanLinesRowY(index);
  const inset =
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  const right = 423 - (5 * theme.semantic.stroke.scale) / 2;
  const separatorHalfStroke =
    (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2;
  const top =
    index === 0
      ? 142 + inset
      : Math.max(142 + inset, y - 26 + separatorHalfStroke);
  const bottom = Math.min(
    486 - inset,
    isLast ? 486 : y + 29 - separatorHalfStroke,
  );
  return {
    x: 153 + inset,
    y: top,
    width: right - 153 - inset,
    height: bottom - top,
  };
}
type ScanFieldOptions = Readonly<{
  text: string;
  index: number;
  theme: ResolvedVideoTheme;
  isLast: boolean;
}>;
/** Authored row origin reused by ScanRow and its preflight producer. */
export function getScanLinesRowY(index: number): number {
  return 178 + index * 55;
}
