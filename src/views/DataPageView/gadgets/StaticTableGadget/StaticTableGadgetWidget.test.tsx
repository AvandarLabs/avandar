/** Draws typed tables with uneven rows. */
import { expect, it } from "vitest";
import { render, screen } from "@/test-utils";
import { StaticTableGadgetWidget } from "./StaticTableGadgetWidget";
import type { GadgetDataSource } from "../GadgetDataSource.types";
it("draws rows with a header", () => {
  render(
    <StaticTableGadgetWidget
      block={{ id: "b", type: "gadget", kind: "static_table", settings: {} }}
      data={{} as GadgetDataSource}
      filters={[]}
      mode="read"
      settings={{ rows: [["County", "Cases"], ["Kern"]], hasHeaderRow: true }}
    />,
  );
  expect(screen.getAllByRole("columnheader")).toHaveLength(2);
  expect(screen.getAllByRole("row")).toHaveLength(2);
});
