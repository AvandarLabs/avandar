import { render } from "@/test-utils";
import { FilterBarTestWrapper } from "./FilterBarTestWrapper";
import { StatefulBar } from "./StatefulBar";
import type { ComponentProps } from "react";

/** Renders a bar that keeps its own filters and choices. */
export function renderStatefulBar(
  options: ComponentProps<typeof StatefulBar> = {},
): ReturnType<typeof render> {
  return render(<StatefulBar {...options} />, {
    wrapper: FilterBarTestWrapper,
  });
}
