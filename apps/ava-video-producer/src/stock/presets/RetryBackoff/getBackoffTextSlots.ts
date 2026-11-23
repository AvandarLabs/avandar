import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getStockLabelSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import { BackoffGeometry } from "./BackoffGeometry";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./RetryBackoff.schema";
/**
 * Shares fixed source-aware labels between retryBackoffContract and
 * RetryBackoff, retaining repeated occurrence identities.
 */
export function getBackoffTextSlots(
  context: StockTextSlotContext<Input>,
): readonly TextSlot[] {
  const { input, theme } = context;
  const geometry = BackoffGeometry.operation;
  const slots: TextSlot[] = [
    getStockLabelSlot(
      theme,
      "retry-backoff",
      ["operationLabel"],
      input.operationLabel,
      geometry.x,
      geometry.y,
      geometry.width,
      geometry.fontSize,
      geometry.maxLines,
    ),
    ...input.attempts.flatMap((attempt, index) => {
      return [
        ...(index < input.attempts.length - 1
          ? _getWaitSlots(context, index)
          : []),
        ..._getAttemptSlots(context, attempt, index),
      ];
    }),
  ];
  return withStockTextClearance(slots, _getNeighbors(input));
}
function _getNeighbors(input: Input) {
  return [
    {
      slotId: "operationLabel",
      below: input.attempts.slice(0, -1).map((_, index) => {
        return `attempts.${index}.wait`;
      }),
    },
    ...input.attempts.slice(0, -1).map((_, index) => {
      return _getWaitNeighbors(input, index);
    }),
    ...input.attempts.flatMap((_, index) => {
      return _getAttemptNeighbors(input, index);
    }),
  ];
}
function _getWaitNeighbors(input: Input, index: number) {
  return {
    slotId: `attempts.${index}.wait`,
    above: ["operationLabel"],
    below: input.showDelayValues
      ? [`attempts.${index}.delayAfter`, `attempts.${index}.delayUnit`]
      : [],
    left: index ? [`attempts.${index - 1}.wait`] : [],
    right:
      index < input.attempts.length - 2 ? [`attempts.${index + 1}.wait`] : [],
  };
}

function _getAttemptNeighbors(input: Input, index: number) {
  return [
    ...(input.showAttemptLabels
      ? [
          {
            slotId: `attempts.${index}.label`,
            below: [`attempts.${index}.outcome`],
          },
          {
            slotId: `attempts.${index}.outcome`,
            above: [`attempts.${index}.label`],
          },
        ]
      : []),
    ...(index < input.attempts.length - 1 && input.showDelayValues
      ? [
          {
            slotId: `attempts.${index}.delayAfter`,
            above: [`attempts.${index}.wait`],
            right: [`attempts.${index}.delayUnit`],
          },
          {
            slotId: `attempts.${index}.delayUnit`,
            above: [`attempts.${index}.wait`],
            left: [`attempts.${index}.delayAfter`],
          },
        ]
      : []),
  ];
}

function _getAttemptSlots(
  { input, theme }: StockTextSlotContext<Input>,
  attempt: Input["attempts"][number],
  index: number,
): WrappedTextSlot[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const shape = BackoffGeometry.slot(index);
  const radius = scales.corner(theme.semantic.corner.label);
  return [
    ...(input.showAttemptLabels
      ? [
          {
            field: "label",
            text: attempt.label,
            source: ["attempts", index, "label"],
            y: 440,
          },
        ]
      : []),
    {
      field: "outcome",
      text: input.outcomeLabels[attempt.outcome],
      source: ["outcomeLabels", attempt.outcome],
      y: 510,
    },
  ].map(({ field, text, source, y }) => {
    const slot = _getAttemptSlot({ theme, field, text, source, index, y });
    return _withLabelRegion(slot, shape, radius);
  });
}
function _getAttemptSlot({
  theme,
  field,
  text,
  source,
  index,
  y,
}: {
  theme: StockTextSlotContext<Input>["theme"];
  field: string;
  text: string;
  source: Array<string | number>;
  index: number;
  y: number;
}): WrappedTextSlot {
  const geometry = BackoffGeometry.label(index, y);
  return {
    ...getStockLabelSlot(
      theme,
      "retry-backoff",
      source,
      text,
      geometry.x,
      geometry.y,
      geometry.width,
      geometry.fontSize,
      geometry.maxLines,
    ),
    slotId: `attempts.${index}.${field}`,
  };
}

function _withLabelRegion(
  slot: WrappedTextSlot,
  shape: ReturnType<typeof BackoffGeometry.slot>,
  radius: number,
): WrappedTextSlot {
  const paint = getStockTextPaint(slot);
  const radiusX = Math.min(radius, shape.width / 2);
  const radiusY = Math.min(radius, shape.height / 2);
  // SVG clamps rx and ry independently. Outside ink gets its height issue.
  const distance =
    paint && paint.yMin >= shape.y && paint.yMax <= shape.y + shape.height
      ? Math.min(
          radiusY,
          Math.max(
            0,
            radiusY - (paint.yMin - shape.y),
            radiusY - (shape.y + shape.height - paint.yMax),
          ),
        )
      : 0;
  const inset = radiusY
    ? Math.ceil(radiusX * (1 - Math.sqrt(1 - (distance / radiusY) ** 2)) * 64) /
      64
    : 0;
  return {
    ...slot,
    availableBounds: {
      x: shape.x + inset,
      y: shape.y,
      width: shape.width - inset * 2,
      height: shape.height,
    },
  };
}

function _getWaitSlots(
  context: StockTextSlotContext<Input>,
  index: number,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const geometry = BackoffGeometry.wait(index);
  const label = getStockLabelSlot.bind(null, theme, "retry-backoff");
  const wait = {
    ...label(
      ["outcomeLabels", "wait"],
      input.outcomeLabels.wait,
      geometry.x,
      geometry.y,
      geometry.width,
      geometry.fontSize,
      geometry.maxLines,
    ),
    slotId: `attempts.${index}.wait`,
  };
  const slots = [
    wait,
    ...(input.showDelayValues ? _getDelaySlots(context, index) : []),
  ];
  return slots.map((slot) => {
    return {
      ...slot,
      availableBounds: { x: 0, y: 0, width: 960, height: 239.5 },
      unsupportedGeometry: theme.semantic.sketch.shape.roughness
        ? "rough-shape"
        : undefined,
    };
  });
}

function _getDelaySlots(
  { input, theme }: StockTextSlotContext<Input>,
  index: number,
): WrappedTextSlot[] {
  const geometry = BackoffGeometry.wait(index);
  const label = getStockLabelSlot.bind(null, theme, "retry-backoff");
  return [
    {
      ...label(
        ["attempts", index, "delayAfter"],
        String(input.attempts[index].delayAfter),
        geometry.x,
        205,
        40,
        16,
        1,
      ),
      breakLongWords: false,
    },
    {
      ...label(
        ["delayUnit"],
        input.delayUnit,
        geometry.x + 50,
        205,
        200,
        14,
        2,
      ),
      slotId: `attempts.${index}.delayUnit`,
    },
  ];
}
