import { VIDEO_FONT_REGISTRY } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { Text } from "../../../graphics-common/Text";
import { getConservativeWidthFromText } from "../../../text/getConservativeWidthFromText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MeasuredForkLabel } from "./MeasuredForkLabel";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

const GRAPHEME_SEGMENTER: Intl.Segmenter = new Intl.Segmenter(undefined, {
  granularity: "grapheme",
});
/** Authored text, baseline and bounds for one fork label. */
export type ForkLabelProps = {
  text: string;
  x: number;
  y: number;
  /**
   * The decision type role; `size` overrides its size, for example in width
   * tests.
   */
  role?: "choice" | "question";
  size?: number;
  width?: number;
  fill?: string;
  fit?: TextFitHint;
};
function _append({ lines, text, width, size }: AppendOptions): string[] {
  const candidate = `${lines.at(-1) ?? ""}${text}`;
  return lines.length &&
    getConservativeWidthFromText({
      text: candidate.trimEnd(),
      fontSize: size,
    }) <= width
    ? [...lines.slice(0, -1), candidate]
    : [...lines, text];
}
function _wrap({
  text,
  width,
  fontSize,
}: Readonly<{
  text: string;
  width: number;
  fontSize: number;
}>): string[] {
  const tokens = text.match(/\S+\s*|\s+/g) ?? [""];
  return tokens.reduce<string[]>((result, token) => {
    return getConservativeWidthFromText({ text: token.trimEnd(), fontSize }) >
      width
      ? Array.from(GRAPHEME_SEGMENTER.segment(token)).reduce(
          (chunks, { segment }) => {
            return _append({
              lines: chunks,
              text: segment,
              width,
              size: fontSize,
            });
          },
          result,
        )
      : _append({ lines: result, text: token, width, size: fontSize });
  }, []);
}
/** Preserves authored wrapping and applies the caller's fit policy. */
export function ForkLabel({
  text,
  x,
  y,
  role = "choice",
  size,
  width = 168,
  fill,
  fit,
}: Readonly<ForkLabelProps>): ReactNode {
  const roleStyle = GraphicThemeHooks.useGraphicTokens().text.graphic[role];
  const fontSize = size ?? roleStyle.fontSize;
  const { lineGap } = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Classic wraps with its own conservative widths and draws one Text per
     line, so each profile has its own label component. */
  if (VIDEO_FONT_REGISTRY[roleStyle.fontId].source === "curated") {
    return (
      <MeasuredForkLabel
        {...{ text, x, y, role, width, fill, fit, fontSize, lineGap }}
      />
    );
  }
  const lines = _wrap({ text, width, fontSize });
  const classicFit: TextFitHint = {
    ...fit,
    width,
    classicValidation: fit?.classicValidation ?? { policy: "width-only" },
  };
  return (
    <g aria-label={text}>
      {lines.map((line, index) => {
        return (
          // prettier-ignore
          // Wrapped text uses fixed line slots within one fork
          // label. Duplicate lines carry no independent state.
          // react-doctor-disable-next-line no-array-index-as-key
          <Text key={index} role={role} x={x} y={y + index * (fontSize + lineGap)} fittedSize={fontSize} anchor="middle" fill={fill} fit={classicFit}>
            {line}
          </Text>
        );
      })}
    </g>
  );
}
/** Inputs for append. */
type AppendOptions = {
  lines: readonly string[];
  text: string;
  width: number;
  size: number;
};
