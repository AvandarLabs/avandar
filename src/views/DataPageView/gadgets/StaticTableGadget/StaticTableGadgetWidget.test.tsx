/** Draws typed tables with uneven rows. */
import { assert, expect, it } from "vitest";
import { render, screen, within } from "@/test-utils";
import { StaticTableGadgetWidget } from "./StaticTableGadgetWidget";
import type { GadgetDataSource } from "../GadgetDataSource.types";

it("draws bordered rows and columns with a header and table outline", () => {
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
  expect(screen.getByRole("table")).toHaveAttribute("data-with-table-border");
  expect(screen.getByRole("columnheader", { name: "County" })).toHaveAttribute(
    "data-with-column-border",
  );
  expect(screen.getByRole("cell", { name: "Kern" })).toHaveAttribute(
    "data-with-column-border",
  );
  expect(screen.getByRole("row", { name: "Kern" })).toHaveAttribute(
    "data-with-row-border",
  );
});

it.each([
  { label: "short header", header: ["County"], body: ["Kern", "12"] },
  { label: "short body row", header: ["County", "Cases"], body: ["Kern"] },
])("shows only saved cells with a $label", ({ header, body }) => {
  render(
    <StaticTableGadgetWidget
      block={{ id: "b", type: "gadget", kind: "static_table", settings: {} }}
      data={{} as GadgetDataSource}
      filters={[]}
      mode="read"
      settings={{ rows: [header, body], hasHeaderRow: true }}
    />,
  );

  const [headerRow, bodyRow] = screen.getAllByRole("row");
  assert(headerRow && bodyRow);
  expect(within(headerRow).getAllByRole("columnheader")).toHaveLength(
    header.length,
  );
  expect(within(bodyRow).getAllByRole("cell")).toHaveLength(body.length);
});
