import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTerminalPromptSlots } from "./getTerminalTypeTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  StockTextLayout,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TerminalTypeInput } from "./TerminalType.schema";

/** Atomic original-source reveal and measured caret for TerminalPrompt. */
export function getTerminalPromptLayout({
  input,
  theme,
  visibleLength,
}: Readonly<{
  input: TerminalTypeInput;
  theme: ResolvedVideoTheme;
  visibleLength: number;
}>): Readonly<{
  symbol: SingleLineTextSlot;
  command: SingleLineTextSlot;
  caret: StockTextRectangle;
}> {
  const slots = getTerminalPromptSlots({ input, theme });
  const measured = _getCheckedLayout(slots.command);
  const visible =
    measured.profile === "generic"
      ? (measured.layout.lines[0]?.run.graphemes.filter((group) => {
          return group.end <= visibleLength;
        }) ?? [])
      : [];
  const last = visible.at(-1);
  const text = input.command.slice(
    0,
    measured.profile === "classic" ? visibleLength : (last?.end ?? 0),
  );
  const advance =
    measured.profile === "classic"
      ? text.length * 13.2
      : last
        ? last.x + last.advance
        : 0;
  return {
    symbol: slots.symbol,
    command: { ...slots.command, text },
    caret: { x: slots.command.x + advance + 4, y: 192, width: 10, height: 23 },
  };
}

function _getCheckedLayout(slot: SingleLineTextSlot): StockTextLayout {
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  return measured.value;
}
