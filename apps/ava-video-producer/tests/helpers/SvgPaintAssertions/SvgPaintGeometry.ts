import assert from "node:assert/strict";
import { type Attributes, type Frame, SvgFrames } from "./SvgFrames";

/** Conservative painted text/rectangle bounds with explicit SVG paint facts. */
export type SvgPaintEnvelope = {
  kind: "text" | "rect";
  text?: string;
  ariaLabel?: string;
  textElementId?: number;
  baselineY?: number;
  fontSize?: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  opacity: number;
  fill: string;
  fillOpacity: number;
  paintIndex: number;
  attributes: Record<string, string>;
};

function _getRectangleEnvelope({
  frame,
  attributes,
  paintIndex,
}: Readonly<{
  frame: Frame;
  attributes: Attributes;
  paintIndex: number;
}>): SvgPaintEnvelope {
  const x = SvgFrames.getSvgNumber({ value: attributes.x, fallback: 0 }),
    y = SvgFrames.getSvgNumber({ value: attributes.y, fallback: 0 }),
    width = SvgFrames.getSvgNumber({ value: attributes.width, fallback: 0 }),
    height = SvgFrames.getSvgNumber({ value: attributes.height, fallback: 0 });
  assert.ok(
    width >= 0 && height >= 0,
    "Unsupported negative rectangle extent.",
  );
  const firstX = frame.translateX + frame.scaleX * x,
    lastX = firstX + frame.scaleX * width;
  const firstY = frame.translateY + frame.scaleY * y,
    lastY = firstY + frame.scaleY * height;
  return {
    kind: "rect",
    left: Math.min(firstX, lastX),
    right: Math.max(firstX, lastX),
    top: Math.min(firstY, lastY),
    bottom: Math.max(firstY, lastY),
    opacity: frame.opacity,
    fill: frame.fill,
    fillOpacity: frame.fillOpacity,
    paintIndex,
    attributes,
  };
}

function _appendTextEnvelope(
  paint: SvgPaintEnvelope[],
  envelope: SvgPaintEnvelope,
): void {
  const previous = paint.at(-1);
  if (
    previous &&
    previous.kind === "text" &&
    previous.textElementId !== undefined &&
    previous.textElementId === envelope.textElementId &&
    previous.baselineY !== undefined &&
    envelope.baselineY !== undefined &&
    Math.abs(previous.baselineY - envelope.baselineY) <= 1e-6
  ) {
    paint[paint.length - 1] = {
      ...previous,
      text: `${previous.text ?? ""}${envelope.text ?? ""}`,
      ariaLabel: previous.ariaLabel ?? envelope.ariaLabel,
      left: Math.min(previous.left, envelope.left),
      right: Math.max(previous.right, envelope.right),
      top: Math.min(previous.top, envelope.top),
      bottom: Math.max(previous.bottom, envelope.bottom),
    };
    return;
  }
  paint.push(envelope);
}

function _paintOverlaps({
  first,
  second,
}: Readonly<{
  first: Readonly<SvgPaintEnvelope>;
  second: Readonly<SvgPaintEnvelope>;
}>): boolean {
  return (
    Math.max(first.left, second.left) + 1e-6 <
      Math.min(first.right, second.right) &&
    Math.max(first.top, second.top) + 1e-6 <
      Math.min(first.bottom, second.bottom)
  );
}

/** Envelope construction, same-line merging, and overlap geometry helpers. */
export const SvgPaintGeometry = {
  /** Builds a transformed rectangle envelope from parsed SVG attributes. */
  getRectangleEnvelope: _getRectangleEnvelope,
  /** Appends a text envelope, merging same-element same-baseline spans. */
  appendTextEnvelope: _appendTextEnvelope,
  /** Returns true when two paint envelopes overlap beyond 1e-6 px. */
  paintOverlaps: _paintOverlaps,
};
