/** Tests how editing grouping fields shapes a plain-words question. */
import { expect, it, vi } from "vitest";
import { render, screen } from "@/test-utils";
import { pickMantineSelectOption } from "@/test-utils/pickMantineSelectOption";
import { DataQuestionFields } from "./DataQuestionFields";

it("offers date buckets when grouping by a date", () => {
  const onChange = vi.fn();
  render(
    <DataQuestionFields
      question={{
        datasetId: "a",
        show: { type: "rows" },
        by: { columnName: "county" },
        order: "largest",
      }}
      columns={[
        { name: "county", dataType: "varchar" },
        { name: "date", dataType: "date" },
      ]}
      onChange={onChange}
    />,
  );
  pickMantineSelectOption("By", "date");
  expect(onChange).toHaveBeenCalledWith({
    datasetId: "a",
    show: { type: "rows" },
    by: { columnName: "date", every: "month" },
  });
  expect(screen.queryByText("Every")).toBeNull();
});

it("only offers Order when a non-date grouping or split can be sorted", () => {
  const columns = [
    { name: "county", dataType: "varchar" },
    { name: "date", dataType: "date" },
  ] as const;
  const total = { datasetId: "a", show: { type: "rows" } } as const;
  const onChange = vi.fn();
  const view = render(
    <DataQuestionFields
      question={total}
      columns={columns}
      onChange={onChange}
    />,
  );
  expect(screen.queryByText("Order")).toBeNull();
  view.rerender(
    <DataQuestionFields
      question={{ ...total, splitBy: "county" }}
      columns={columns}
      onChange={onChange}
    />,
  );
  expect(screen.getByText("Order")).toBeVisible();
  view.rerender(
    <DataQuestionFields
      question={{ ...total, by: { columnName: "county" } }}
      columns={columns}
      onChange={onChange}
    />,
  );
  expect(screen.getByText("Order")).toBeVisible();
  view.rerender(
    <DataQuestionFields
      question={{
        ...total,
        by: { columnName: "date", every: "month" },
        splitBy: "county",
      }}
      columns={columns}
      onChange={onChange}
    />,
  );
  expect(screen.queryByText("Order")).toBeNull();
});
