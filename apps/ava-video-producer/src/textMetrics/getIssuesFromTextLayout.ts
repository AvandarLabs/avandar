import { isDefined, prop } from "@avandar/utils";
import type {
  TextIssue,
  TextLayout,
  TextLayoutConstraints,
  TextRun,
  TextStyle,
} from "./textMetrics.types";

type LayoutValidationOptions = {
  layout: Readonly<TextLayout>;
  style: Readonly<TextStyle>;
  constraints: Readonly<TextLayoutConstraints>;
};

function _getRequiredLineHeight(run: Readonly<TextRun>): number {
  const verticalOffset = run.ascender - run.descender;
  return Math.max(
    run.ascender + run.descender,
    -2 * (run.inkBounds?.yMin ?? 0) - verticalOffset,
    2 * (run.inkBounds?.yMax ?? 0) + verticalOffset,
  );
}

function _getGeometryIssues({
  layout,
  style,
  constraints,
}: Readonly<LayoutValidationOptions>): TextIssue[] {
  const candidates: Array<TextIssue | undefined> = [
    layout.lines.length > constraints.maxLines
      ? {
          reason: "line-overflow",
          available: constraints.maxLines,
          required: layout.lines.length,
        }
      : undefined,
    ...layout.lines.map(({ run, start, end }) => {
      const required = _getRequiredLineHeight(run);
      return required > style.lineHeight
        ? {
            reason: "line-overlap" as const,
            start,
            end,
            available: style.lineHeight,
            required,
          }
        : undefined;
    }),
    layout.width > constraints.width
      ? {
          reason: "word-overflow",
          available: constraints.width,
          required: layout.width,
        }
      : undefined,
    constraints.height !== undefined && layout.height > constraints.height
      ? {
          reason: "height-overflow",
          available: constraints.height,
          required: layout.height,
        }
      : undefined,
  ];
  return candidates.filter(isDefined);
}

/** Reports line, ink and height failures without expanding line boxes. */
export function getIssuesFromTextLayout(
  options: Readonly<LayoutValidationOptions>,
): TextIssue[] {
  const { layout, style } = options;
  if (
    ![
      layout.width,
      layout.height,
      ...layout.lines.map(prop("baseline")),
    ].every(Number.isFinite)
  ) {
    return [{ reason: "invalid-input", field: "geometry" }];
  }
  return _getGeometryIssues(options).map((issue) => {
    return {
      ...issue,
      fontId: style.font.fontId,
      instanceId: style.font.instanceId,
      requiredBounds: layout.bounds,
      requiredWidth: layout.width,
      requiredHeight: layout.height,
      requiredLines: layout.lines.length,
    };
  });
}
