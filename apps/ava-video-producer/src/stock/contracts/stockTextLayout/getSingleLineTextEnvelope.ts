import { getUnionFromBounds } from "../../../textMetrics/getUnionFromBounds";
import { getSingleLineTextLayout } from "./getSingleLineTextLayout";
import type {
  Result,
  TextBounds,
  TextLayout,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "./stockTextLayout.types";

type Envelope = Readonly<{
  bounds: TextBounds;
  inkBounds: TextBounds | null;
  width: number;
  height: number;
}>;
/**
 * Checks bounded legal animation witnesses without replacing the painted
 * run.
 */
export function getSingleLineTextEnvelope(
  slot: SingleLineTextSlot,
  style: Readonly<TextStyle>,
  primary: TextLayout,
): Result<Envelope | undefined> {
  if (slot.envelopeTexts === undefined) return { ok: true, value: undefined };
  if (
    !Array.isArray(slot.envelopeTexts) ||
    slot.envelopeTexts.length > 64 ||
    slot.envelopeTexts.some((text) => {
      return (
        typeof text !== "string" ||
        (slot.displayPolicy !== "literal-data" && /[\r\n]/u.test(text))
      );
    })
  ) {
    return {
      ok: false,
      issues: [{ reason: "invalid-input", field: "envelopeTexts" }],
    };
  }
  const results = slot.envelopeTexts.map((text) => {
    return getSingleLineTextLayout(
      { ...slot, text, envelopeTexts: undefined },
      style,
    );
  });
  const issues = results.flatMap((result) => {
    return result.ok ? [] : result.issues;
  });
  if (issues.length) return { ok: false, issues };
  const layouts = [
    primary,
    ...results.flatMap((result) => {
      return result.ok ? [result.value] : [];
    }),
  ];
  const bounds = getUnionFromBounds(
    layouts.map((layout) => {
      return layout.bounds;
    }),
  )!;
  const inkBounds = getUnionFromBounds(
    layouts.flatMap((layout) => {
      return layout.inkBounds ? [layout.inkBounds] : [];
    }),
  );
  const reason =
    bounds.width > slot.width
      ? "word-overflow"
      : slot.height !== undefined && bounds.height > slot.height
        ? "height-overflow"
        : undefined;
  if (reason) {
    return {
      ok: false,
      issues: [
        {
          reason,
          field: "envelopeTexts",
          requiredWidth: bounds.width,
          requiredHeight: bounds.height,
          requiredLines: 1,
        },
      ],
    };
  }
  return {
    ok: true,
    value: { bounds, inkBounds, width: bounds.width, height: bounds.height },
  };
}
