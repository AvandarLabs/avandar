import { getCodeTextSlot } from "../../presets/legacy/getCodeTextSlot";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PROMPT_SIZE } from "./TerminalType.constants";
import type { Props as TerminalProps } from "./TerminalType.types";

type Options = {
  input: TerminalProps["input"];
  command: string;
  terminalX: number;
};

type CommandPaint = { text: string; advance: number };

function _getCommandSlot({
  input,
  terminalX,
  theme,
  shapes,
}: Readonly<
  Pick<Options, "input" | "terminalX"> & {
    theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
    shapes: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  }
>) {
  const inset = shapes.stroke(theme.components.Panel.strokeWidth) / 2;
  const top = 164 + shapes.stroke(theme.components.CodeWindow.dividerWidth) / 2;
  return getCodeTextSlot({
    item: "terminal-type",
    roleName: "field",
    size: PROMPT_SIZE,
    theme,
    slotId: "command",
    fieldPath: ["command"],
    text: input.command,
    x: terminalX,
    y: 211,
    width: 730,
    availableBounds: {
      x: 70 + inset,
      y: top,
      width: 820 - 2 * inset - (input.showCaret ? 14 : 0),
      height: 522 - inset - top,
    },
    classicReference: { fontId: "courier", fontSize: 22 },
  });
}

/** Measures a terminal command and positions its caret at an atomic prefix. */
export function useTerminalCommandPaint({
  input,
  command,
  terminalX,
}: Readonly<Options>): CommandPaint | undefined {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const slot = _getCommandSlot({ input, terminalX, theme, shapes });
  const measured = measureSlotForPaint({ collector, slot });
  if (!measured || measured.profile === "classic") {
    return measured
      ? { text: command, advance: command.length * 13.2 }
      : undefined;
  }
  const groups = measured.layout.lines[0]?.run.graphemes ?? [];
  const envelopeTexts = [
    "",
    ...[
      ...new Set(
        groups.map(({ end }) => {
          return end;
        }),
      ),
    ].map((end) => {
      return input.command.slice(0, end);
    }),
  ];
  if (!measureSlotForPaint({ collector, slot: { ...slot, envelopeTexts } })) {
    return undefined;
  }
  const last = groups
    .filter(({ end }) => {
      return end <= command.length;
    })
    .at(-1);
  return {
    text: input.command.slice(0, last?.end ?? 0),
    advance: last ? last.x + last.advance : 0,
  };
}
