import { getCodeTextSlot } from "../../presets/legacy/getCodeTextSlot";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PROMPT_SIZE } from "./TerminalType.constants";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Props as TerminalProps } from "./TerminalType.types";
import { prop } from "@avandar/utils";

type Options = {
  input: TerminalProps["input"];
  command: string;
  terminalX: number;
  bounds: StockTextRectangle;
};

type CommandPaint = { text: string; advance: number };

function _getCommandSlot({
  input,
  terminalX,
  theme,
  bounds,
}: Readonly<
  Pick<Options, "input" | "terminalX" | "bounds"> & {
    theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
  }
>) {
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
      ...bounds,
      width: bounds.width - (input.showCaret ? 14 : 0),
    },
    classicReference: { fontId: "courier", fontSize: 22 },
  });
}

/** Measures a terminal command and positions its caret at an atomic prefix. */
export function useTerminalCommandPaint({
  input,
  command,
  terminalX,
  bounds,
}: Readonly<Options>): CommandPaint | undefined {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slot = _getCommandSlot({ input, terminalX, theme, bounds });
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
        groups.map(prop("end")),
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
