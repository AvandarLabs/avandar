import { i18n } from "@lingui/core";
import { afterEach, expect, it } from "vitest";
import { render, screen } from "@/test-utils";
import { ChartResultPeriod } from "./ChartResultPeriod";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";

const PERIOD = { first: "2020-05-02", last: "2020-05-30" };

function _filter({
  filterId,
  test,
}: {
  filterId: string;
  test: AppliedFilter["test"];
}): AppliedFilter {
  return {
    filterId,
    label: filterId,
    target: { datasetId: "a", columnName: filterId },
    test,
  };
}
const COUNTY = _filter({ filterId: "county", test: { in: ["Kern"] } });
const DAYS = _filter({
  filterId: "day",
  test: { from: "2020-05-01", to: "2020-05-31" },
});

afterEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

const DAY_FIELD = { datasetId: "a", columnName: "day" };

it("leaves out a date filter on the field that the period was read from", () => {
  const view = render(
    <ChartResultPeriod
      period={PERIOD}
      periodField={DAY_FIELD}
      filters={[COUNTY, DAYS]}
    />,
  );
  expect(screen.getByText("May 2, 2020 to May 30, 2020, Kern")).toBeVisible();
  view.unmount();

  render(<ChartResultPeriod period={undefined} filters={[COUNTY, DAYS]} />);
  expect(screen.getByText("Kern, May 1, 2020 to May 31, 2020")).toBeVisible();
});

it.each([
  { what: "another field", periodField: DAY_FIELD, column: "report_date" },
  {
    what: "the same name in other data",
    periodField: { datasetId: "b", columnName: "day" },
    column: "day",
  },
  {
    what: "a field that cannot be told",
    periodField: undefined,
    column: "day",
  },
])(
  "names a date filter on $what beside the period",
  ({ periodField, column }) => {
    render(
      <ChartResultPeriod
        period={PERIOD}
        periodField={periodField}
        filters={[_filter({ filterId: column, test: DAYS.test })]}
      />,
    );
    expect(
      screen.getByText(
        `May 2, 2020 to May 30, 2020, ${column}: May 1, 2020 to May 31, 2020`,
      ),
    ).toBeVisible();
  },
);

it("keeps its parts apart in Chinese", () => {
  i18n.loadAndActivate({ locale: "zh-Hans", messages: {} });
  render(
    <ChartResultPeriod
      period={undefined}
      filters={[COUNTY, _filter({ filterId: "city", test: { in: ["Napa"] } })]}
    />,
  );
  expect(screen.getByText("Kern, Napa")).toBeVisible();
});
