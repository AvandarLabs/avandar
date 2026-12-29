import type { FitText } from "../../primitives/FitText/FitText";
import type { Input } from "./DashboardSlotAssembly.schema";

type LineGeometry = {
  widget: Input["widgets"][number];
  x: number;
  y: number;
  width: number;
  bodyLines: number;
};
type LineLabel = Pick<
  Parameters<typeof FitText>[0],
  | "text"
  | "x"
  | "y"
  | "width"
  | "fontSize"
  | "maxLines"
  | "breakLongWords"
  | "normalizeWhitespace"
>;

/** Line slots for dashboard fit checks and body paint. */
export function getDashboardWidgetLineLabels({
  widget,
  width,
  x,
  y,
  bodyLines,
}: Readonly<LineGeometry>): LineLabel[] {
  const list = widget.kind === "list";
  const value = widget.kind === "value";
  return widget.lines.map((text, index) => {
    return {
      text,
      x: x + (list ? 22 : 12),
      y: y + index * bodyLines * 15.6,
      width: width - (list ? 34 : 24),
      fontSize: value ? 16 : 12,
      maxLines: value ? 4 : bodyLines,
      breakLongWords: true,
      normalizeWhitespace: true,
    };
  });
}
