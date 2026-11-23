import type {
  TextIssue,
  TextLayout,
  TextLayoutConstraints,
  TextStyle,
  TextRun,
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
  const issues: TextIssue[] = [];
  if (layout.lines.length > constraints.maxLines) {
    issues.push({
      reason: "line-overflow",
      available: constraints.maxLines,
      required: layout.lines.length,
    });
  }
  layout.lines.forEach(({ run, start, end }) => {
    const required = _getRequiredLineHeight(run);
    if (required > style.lineHeight) {
      issues.push({
        reason: "line-overlap",
        start,
        end,
        available: style.lineHeight,
        required,
      });
    }
  });
  if (layout.width > constraints.width) {
    issues.push({
      reason: "word-overflow",
      available: constraints.width,
      required: layout.width,
    });
  }
  if (constraints.height !== undefined && layout.height > constraints.height) {
    issues.push({
      reason: "height-overflow",
      available: constraints.height,
      required: layout.height,
    });
  }
  return issues;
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
      ...layout.lines.map(({ baseline }) => {
        return baseline;
      }),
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
