import { GenericText } from "../../../graphics-common/GenericText";
import { Text } from "../../../graphics-common/Text";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  fitted: StockTextLayout;
  role: "choice" | "question";
  roleStyle: ResolvedTypeStyle;
  fill?: string;
  slotId?: string;
  filter?: string;
}>;
function _getClassicLines({
  fitted,
  role,
  fill,
}: Props & { fitted: StockTextLayout & { profile: "classic" } }): ReactNode {
  const lines = fitted.lines.reduce<Array<{ text: string; start: number }>>(
    (result, text) => {
      const last = result.at(-1);
      result.push({ text, start: last ? last.start + last.text.length : 0 });
      return result;
    },
    [],
  );
  return lines.map(({ text, start }, index) => {
    return (
      <Text
        key={start}
        role={role}
        x={fitted.slot.x}
        y={fitted.slot.y + index * fitted.style.lineHeight}
        fittedSize={fitted.slot.fontSize}
        anchor="middle"
        fill={fill}
      >
        {text}
      </Text>
    );
  });
}
function _getGenericLines({
  fitted,
  roleStyle,
  fill,
  slotId,
  filter,
}: Props & { fitted: StockTextLayout & { profile: "generic" } }): ReactNode {
  const firstBaseline = fitted.layout.lines[0]?.baseline ?? 0;
  return fitted.layout.lines.map((line) => {
    return (
      <GenericText
        key={line.start}
        x={fitted.slot.x}
        y={fitted.slot.y + line.baseline - firstBaseline}
        anchor="middle"
        role={roleStyle}
        style={fitted.style}
        run={line.run}
        slotId={slotId}
        fill={fill}
        filter={filter}
      >
        {fitted.slot.text.slice(line.start, line.end)}
      </GenericText>
    );
  });
}
/**
 * Paints ForkLabel's already checked lines without changing their glyph runs.
 */
export function ForkLabelLines({ fitted, ...props }: Props): ReactNode {
  const filter = GraphicThemeHooks.useGraphicFilter(
    `text.graphic.${props.role}`,
  );
  return fitted.profile === "classic"
    ? _getClassicLines({ ...props, fitted })
    : _getGenericLines({ ...props, fitted, filter });
}
