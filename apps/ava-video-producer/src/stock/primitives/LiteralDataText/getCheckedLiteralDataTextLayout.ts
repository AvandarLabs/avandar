import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

type Options = Readonly<{
  value: string;
  x: number;
  y: number;
  role: ResolvedTypeStyle;
  slot: SingleLineTextSlot;
}>;
function _doesContextMatch({ value, x, y, role, slot }: Options): boolean {
  const fields = [
    "fontSize",
    "fontId",
    "fontFamily",
    "fontWeight",
    "fontStyle",
    "letterSpacing",
    "lineHeight",
    "textTransform",
    "fontVariantNumeric",
    "strokeWidth",
  ] as const;
  return (
    slot.text === value &&
    slot.x === x &&
    slot.y === y &&
    slot.policy === "single-line" &&
    slot.displayPolicy === "literal-data" &&
    slot.tokenPath === "text.graphic.data" &&
    (slot.anchor ?? "start") === "start" &&
    slot.fontSize === role.fontSize &&
    fields.every((field) => {
      return slot.role[field] === role[field];
    })
  );
}
/** Checks producer raw source, actual typography and placement before paint. */
export function getCheckedLiteralDataTextLayout(
  options: Options,
): StockTextLayout {
  const { slot, role } = options;
  if (!_doesContextMatch(options)) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    role,
    fontSize: role.fontSize,
  });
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
