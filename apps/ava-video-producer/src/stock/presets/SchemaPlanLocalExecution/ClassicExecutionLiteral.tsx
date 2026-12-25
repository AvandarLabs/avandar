import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  measured: NonNullable<
    ComponentProps<typeof PaintedLiteralDataText>["fitted"]
  >;
  value: string;
  x: number;
  y: number;
  /** The width it has room for. */
  room: number;
  /** Its size as a share of the size Classic paints exact data at. */
  scale: number;
  color?: string;
};

/**
 * An exact value in the Classic theme, whose letters are only as far apart as
 * there is room for.
 */
export function ClassicExecutionLiteral({
  measured,
  value,
  x,
  y,
  room,
  scale,
  color,
}: Readonly<Props>): ReactNode {
  const { fontSize, role } = measured.slot;
  // No letter is wider than the type size.
  const free = Math.max(0, room / fontSize / Math.max(1, value.length) - 1);
  const letterSpacing =
    role.letterSpacing && Math.min(role.letterSpacing, free);
  const fitted = {
    ...measured,
    slot: { ...measured.slot, role: { ...role, letterSpacing } },
  };
  return scale < 1 ? (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <PaintedLiteralDataText
        fitted={fitted}
        position={{ x: 0, y: 0 }}
        color={color}
      />
    </g>
  ) : (
    <PaintedLiteralDataText fitted={fitted} color={color} />
  );
}
