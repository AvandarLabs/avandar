import { expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@/test-utils";
import {
  getMantineSelectDropdown,
  pickMantineSelectOption,
} from "@/test-utils/pickMantineSelectOption";
import {
  drawGadgetSetup,
  initialChartSettings,
} from "./GadgetSetupCard.fixtures";

// The shared fixture registers mocks before these subjects are loaded.
const { ChartGadgetSettings } =
  await import("../../../ChartGadget/ChartGadgetSettings");
const { ControlledChart } = await import("./ControlledChart.testUtils");
const { GadgetSetupCard } = await import("../GadgetSetupCard");

it("makes a chart from two choices, without typing", () => {
  const onChange = vi.fn();
  drawGadgetSetup({
    element: <GadgetSetupCard kind="chart" onChange={onChange} />,
  });
  pickMantineSelectOption("From", "California COVID cases");
  fireEvent.click(screen.getByRole("button", { name: "cases by month" }));
  expect(onChange.mock.lastCall?.[0]).toMatchObject({
    columns: { vizConfig: { vizType: "line" } },
    query: { sql: expect.stringContaining("date_trunc('month'") },
  });
});

it("lists page data first and preselects the single dataset", () => {
  drawGadgetSetup({
    element: <GadgetSetupCard kind="chart" onChange={vi.fn()} />,
    pageData: ["a"],
  });
  expect(screen.getByRole("button", { name: "cases by month" })).toBeTruthy();
  fireEvent.click(screen.getByRole("combobox", { name: "From" }));
  const dropdown = within(getMantineSelectDropdown("From"));
  expect(
    dropdown.getAllByRole("option", { hidden: true }).map((option) => {
      return option.textContent;
    }),
  ).toEqual(["California COVID cases", "Beds"]);
  expect(dropdown.getByText("On this page")).toBeTruthy();
  expect(dropdown.getByText("Other data")).toBeTruthy();
});

it("saves a limit of eight groups when the drawing changes to pie", () => {
  const onChange = vi.fn();
  drawGadgetSetup({
    element: (
      <ChartGadgetSettings
        settings={initialChartSettings}
        onChange={onChange}
      />
    ),
  });
  fireEvent.click(screen.getByRole("button", { name: "Pie" }));
  expect(onChange.mock.lastCall?.[0]).toMatchObject({
    topGroups: 8,
    query: initialChartSettings.query,
    columns: { vizConfig: { vizType: "pie" } },
  });
});

it("keeps Bars across a date regroup after the author picks Pie then Bars", () => {
  const changed = vi.fn();
  drawGadgetSetup({ element: <ControlledChart onChange={changed} /> });
  fireEvent.click(screen.getByRole("button", { name: "Pie" }));
  fireEvent.click(screen.getByRole("button", { name: "Bars" }));
  pickMantineSelectOption("By", "date");
  expect(changed.mock.lastCall?.[0]).toMatchObject({
    query: { form: { by: { columnName: "date" } } },
    columns: { vizConfig: { vizType: "bar" } },
  });
});

it("makes a total with one answer when the selected data has only a measure", () => {
  const changed = vi.fn();
  drawGadgetSetup({
    element: <GadgetSetupCard kind="chart" onChange={changed} />,
  });
  pickMantineSelectOption("From", "Beds");
  fireEvent.click(screen.getByRole("button", { name: "Total beds" }));
  expect(changed.mock.lastCall?.[0]).toMatchObject({
    query: {
      form: { datasetId: "b", show: { type: "sum", columnName: "beds" } },
      sql: 'SELECT sum("beds") AS "beds" FROM "b"',
    },
  });
});

it("keeps an explicitly selected pie when its labels become months", () => {
  const changed = vi.fn();
  drawGadgetSetup({ element: <ControlledChart onChange={changed} /> });
  fireEvent.click(screen.getByRole("button", { name: "Pie" }));
  pickMantineSelectOption("By", "date");
  expect(changed.mock.lastCall?.[0]).toMatchObject({
    query: { form: { by: { columnName: "date", every: "month" } } },
    columns: { vizConfig: { vizType: "pie", vizTypeChosenByAuthor: true } },
  });
});
