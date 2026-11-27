import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import {
  FIRST_LINE_Y,
  LINE_STEP,
  BADGE_TOP,
  BADGE_WIDTH,
} from "../../graphics-code/CodeFocus/CodeFocus.constants";
import {
  getEyebrowTextSlot,
  getPillTextSlot,
} from "../../graphics-common/getSharedGraphicTextSlots";
import {
  getCodeTextSlot,
  getCodeWindowTitleSlot,
} from "../legacy/getCodeTextSlot";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { CodeFocusInput } from "./CodeFocus.schema";

/** Complete code inventory, measuring each joined line without separators. */
export function getCodeFocusTextSlots({
  input,
  theme,
}: StockTextSlotContext<CodeFocusInput>): readonly SingleLineTextSlot[] {
  const copy = getCodeFocusStaticSlots(theme);
  return [
    copy.heading,
    copy.pill,
    getCodeWindowTitleSlot({ item: "code-focus", text: input.title, theme }),
    ...input.lines.flatMap((codeTokens, index) => {
      const line = getCodeFocusLineLayout({ codeTokens, index, theme });
      return [line.gutter, line.slot];
    }),
    getCodeFocusFooterSlot({ text: input.footer, theme }),
  ];
}
/** Shared code study labels, including clearance beside the badge outline. */
export function getCodeFocusStaticSlots(
  theme: ResolvedVideoTheme,
): Readonly<{ heading: SingleLineTextSlot; pill: SingleLineTextSlot }> {
  const copy = LEGACY_DISPLAY_COPY["code-focus"];
  const identity = (field: string) => {
    return {
      item: "code-focus",
      slotId: `displayCopy.${field}`,
      fieldPath: ["displayCopy", field],
      tokenPath: "text.graphic.pill",
    };
  };
  const x = 960 - theme.semantic.layout.graphic.margin - BADGE_WIDTH;
  const pill = getPillTextSlot({
    theme,
    x,
    y: BADGE_TOP,
    width: BADGE_WIDTH,
    text: getStockDisplayCopyFromDescriptor({ descriptor: copy.exampleCode }),
    identity: identity("exampleCode"),
  });
  const heading = getEyebrowTextSlot({
    theme,
    text: getStockDisplayCopyFromDescriptor({ descriptor: copy.codeFocus }),
    identity: { ...identity("codeFocus"), tokenPath: "text.graphic.eyebrow" },
    availableBounds: {
      x: 0,
      y: 0,
      width: x - (theme.components.Pill.strokeAlpha > 0 ? 0.5 : 0),
      height: 111,
    },
  });
  return {
    heading: { ...heading, unsupportedGeometry: pill.unsupportedGeometry },
    pill,
  };
}
/** Joined line, numbered gutter, token ranges and highlight rectangle. */
export function getCodeFocusLineLayout(
  options: CodeLineOptions,
): CodeLineLayout {
  const { codeTokens, index } = options;
  const y = FIRST_LINE_Y + index * LINE_STEP;
  return {
    slot: _getLineSlot(options, false),
    gutter: _getLineSlot(options, true),
    tokens: codeTokens.map((token, tokenIndex) => {
      const start = codeTokens.slice(0, tokenIndex).reduce((length, entry) => {
        return length + entry.text.length;
      }, 0);
      return {
        ...token,
        tokenId: `lines.${index}.tokens.${tokenIndex}`,
        start,
        end: start + token.text.length,
      };
    }),
    highlight: { x: 84, y: y - 23, width: 792, height: 40 },
  };
}
function _getLineSlot(
  { codeTokens, index, theme }: CodeLineOptions,
  isGutter: boolean,
): SingleLineTextSlot {
  const bounds = _getLineBounds(index, theme, isGutter);
  return getCodeTextSlot({
    theme,
    item: "code-focus",
    slotId: `lines.${index}${isGutter ? ".gutter" : ""}`,
    fieldPath: ["lines", index],
    roleName: isGutter ? "lineNumber" : "code",
    text: isGutter
      ? String(index + 1)
      : codeTokens
          .map((token) => {
            return token.text;
          })
          .join(""),
    x: isGutter ? 111 : 144,
    y: FIRST_LINE_Y + index * LINE_STEP,
    anchor: isGutter ? "end" : "start",
    width: isGutter ? 27 : 718,
    availableBounds: bounds,
    unsupportedGeometry:
      theme.semantic.sketch.box.roughness ||
      theme.semantic.sketch.shape.roughness
        ? "rough-pill"
        : undefined,
    classicReference: isGutter
      ? undefined
      : { fontId: "courier", fontSize: 21 },
    classicValidation: isGutter ? { policy: "unbounded" } : undefined,
  });
}
function _getLineBounds(
  index: number,
  theme: ResolvedVideoTheme,
  isGutter: boolean,
) {
  const y = FIRST_LINE_Y + index * LINE_STEP;
  const inset =
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  const top =
    index === 0
      ? 164 +
        (theme.components.CodeWindow.dividerWidth *
          theme.semantic.stroke.scale) /
          2
      : y - LINE_STEP + 17;
  const bottom = Math.min(
    y + 17,
    478 -
      (theme.components.CodeFocus.dividerWidth * theme.semantic.stroke.scale) /
        2,
  );
  const x = isGutter ? 84 + inset : 144;
  return {
    x,
    y: top,
    width: (isGutter ? 144 : 876 - inset) - x,
    height: bottom - top,
  };
}
type CodeLineOptions = Readonly<{
  codeTokens: ReadonlyArray<Readonly<CodeFocusInput["lines"][number][number]>>;
  index: number;
  theme: ResolvedVideoTheme;
}>;
/** Source token ownership remains in original half-open UTF16 ranges. */
export type CodeLineLayout = Readonly<{
  slot: SingleLineTextSlot;
  gutter: SingleLineTextSlot;
  tokens: ReadonlyArray<
    Readonly<
      CodeFocusInput["lines"][number][number] & {
        tokenId: string;
        start: number;
        end: number;
      }
    >
  >;
  highlight: Readonly<{ x: number; y: number; width: number; height: number }>;
}>;
/** Footer baseline and divider clearance shared with CodeFooter. */
export function getCodeFocusFooterSlot({
  text,
  theme,
}: Readonly<{ text: string; theme: ResolvedVideoTheme }>): SingleLineTextSlot {
  const inset =
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  const top =
    478 +
    (theme.components.CodeFocus.dividerWidth * theme.semantic.stroke.scale) / 2;
  const left = Math.max(
    70 + inset,
    107 + theme.components.CodeFocus.footerDotRadius,
  );
  return getCodeTextSlot({
    item: "code-focus",
    slotId: "footer",
    fieldPath: ["footer"],
    theme,
    roleName: "pill",
    text,
    x: 122,
    y: 505,
    width: 738,
    availableBounds: {
      x: left,
      y: top,
      width: 890 - inset - left,
      height: 522 - inset - top,
    },
    unsupportedGeometry:
      theme.semantic.sketch.box.roughness ||
      theme.semantic.sketch.shape.roughness
        ? "rough-pill"
        : undefined,
    classicReference: { fontId: "courier", fontSize: 13 },
  });
}
