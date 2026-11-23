import { getBoundsFromEdges } from "./getBoundsFromEdges";
import { getTextLayoutFromText } from "./getTextLayoutFromText";
import { getUnionFromBounds } from "./getUnionFromBounds";
import { isFiniteTextBounds } from "./isFiniteTextBounds";
import { TEXT_METRICS_LIMITS } from "./textMetrics.constants";
import type {
  Result,
  TextEnvelope,
  TextIssue,
  TextBounds,
  TextLayoutConstraints,
  TextStyle,
} from "./textMetrics.types";

function _getMaximum(
  issues: readonly TextIssue[],
  field: "requiredWidth" | "requiredHeight" | "requiredLines",
  initial: number,
): number {
  return Math.max(
    initial,
    ...issues.map((issue) => {
      return issue[field] ?? 0;
    }),
  );
}

function _getAggregateIssue(
  issues: readonly TextIssue[],
  candidates: readonly TextBounds[],
  lineCount: number,
): TextIssue {
  const finite = candidates.filter(isFiniteTextBounds);
  const knownBounds = finite.reduce(
    (largest, bound) => {
      return bound.height > largest.height ? bound : largest;
    },
    getBoundsFromEdges({ xMin: 0, yMin: 0, xMax: 0, yMax: 0 }),
  );
  return {
    reason: "invalid-input",
    field: "geometry",
    knownBounds,
    requiredWidth: _getMaximum(
      issues,
      "requiredWidth",
      Math.max(
        0,
        ...finite.map((bound) => {
          return bound.width;
        }),
      ),
    ),
    requiredHeight: _getMaximum(
      issues,
      "requiredHeight",
      Math.max(
        0,
        ...finite.map((bound) => {
          return bound.height;
        }),
      ),
    ),
    requiredLines: _getMaximum(issues, "requiredLines", lineCount),
  };
}

function _getEnvelope(
  layouts: TextEnvelope["layouts"],
  failures: TextEnvelope["failures"],
): Result<TextEnvelope> {
  const issues = failures.flatMap((failure) => {
    return failure.issues;
  });
  const measuredBounds = layouts.map(({ layout }) => {
    return layout.bounds;
  });
  const failedBounds = issues.flatMap((issue) => {
    const bounds = issue.requiredBounds ?? issue.knownBounds;
    return bounds ? [bounds] : [];
  });
  const candidates = [...measuredBounds, ...failedBounds];
  const bounds =
    getUnionFromBounds(candidates) ??
    getBoundsFromEdges({ xMin: 0, yMin: 0, xMax: 0, yMax: 0 });
  const measuredLines = Math.max(
    0,
    ...layouts.map(({ layout }) => {
      return layout.lines.length;
    }),
  );
  if (!isFiniteTextBounds(bounds)) {
    return {
      ok: false,
      issues: [_getAggregateIssue(issues, candidates, measuredLines)],
    };
  }
  return {
    ok: true,
    value: {
      complete: issues.every((issue) => {
        return issue.requiredBounds !== undefined;
      }),
      bounds,
      width: _getMaximum(issues, "requiredWidth", bounds.width),
      height: _getMaximum(issues, "requiredHeight", bounds.height),
      maxLines: _getMaximum(issues, "requiredLines", measuredLines),
      layouts,
      failures,
    },
  };
}

/**
 * Bounds supplied styles and labels incomplete geometry for portability checks.
 */
export function getTextEnvelopeFromStyles({
  text,
  styles,
  constraints,
}: Readonly<{
  text: string;
  styles: ReadonlyArray<Readonly<TextStyle>>;
  constraints: Readonly<TextLayoutConstraints>;
}>): Result<TextEnvelope> {
  if (!styles.length || styles.length > TEXT_METRICS_LIMITS.styles) {
    return {
      ok: false,
      issues: [{ reason: "invalid-input", field: "styles" }],
    };
  }
  const layouts: TextEnvelope["layouts"] = [];
  const failures: TextEnvelope["failures"] = [];
  styles.forEach((style, styleIndex) => {
    const result = getTextLayoutFromText({ text, style, constraints });
    if (result.ok) {
      layouts.push({ styleIndex, layout: result.value });
    } else {
      failures.push({ styleIndex, issues: result.issues });
    }
  });
  return _getEnvelope(layouts, failures);
}
