import { i18n } from "@lingui/core";
import { afterEach, expect, it } from "vitest";
import { render, screen } from "@/test-utils";
import { ChartResultPeriod } from "./ChartResultPeriod";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";

const PERIOD = { first: "2020-05-02", last: "2020-05-30" };

function _filter(
  filterId: string,
  test: AppliedFilter["test"],
): AppliedFilter {
  return {
    filterId,
    label: filterId,
    target: { datasetId: "a", columnName: filterId },
    test,
  };
}
const COUNTY = _filter("county", { in: ["Kern"] });
const DAYS = _filter("day", { from: "2020-05-01", to: "2020-05-31" });

afterEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

it("names a date filter only where no period already says the dates", () => {
  const view = render(
    <ChartResultPeriod period={PERIOD} filters={[COUNTY, DAYS]} />,
  );
  expect(screen.getByText("May 2, 2020 to May 30, 2020, Kern")).toBeVisible();
  view.unmount();

  render(<ChartResultPeriod period={undefined} filters={[COUNTY, DAYS]} />);
  expect(
    screen.getByText("Kern, May 1, 2020 to May 31, 2020"),
  ).toBeVisible();
});

it("keeps its parts apart in Chinese", () => {
  i18n.loadAndActivate({ locale: "zh-Hans", messages: {} });
  render(
    <ChartResultPeriod
      period={undefined}
      filters={[COUNTY, _filter("city", { in: ["Napa"] })]}
    />,
  );
  expect(screen.getByText("Kern, Napa")).toBeVisible();
});
