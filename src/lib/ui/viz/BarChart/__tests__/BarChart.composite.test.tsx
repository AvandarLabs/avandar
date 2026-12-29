import { BarChartTestFixtures } from "./BarChartTestFixtures";

const {
  expect,
  it,
  mantineCompositeChartMock,
  lastProps,
  renderBar,
  BAR_BASELINE,
} = BarChartTestFixtures;

it("applies default linear and explicit step curve when bar and line share a field in either order", () => {
  type CompositeMockProps = {
    curveType?: string;
    series: ReadonlyArray<{ name: string; type: string }>;
    barProps: (s: { name: string; type: string }) => { fillOpacity?: number };
    lineProps: (s: { name: string; type: string }) => { type?: string };
  };

  renderBar({
    ...BAR_BASELINE,
    series: [
      { renderAs: "bar", key: "v", fillOpacity: 0.4 },
      { renderAs: "line", key: "v" },
    ],
  });
  const barFirstDefault = lastProps<CompositeMockProps>(
    mantineCompositeChartMock,
  );
  const barFirstLine = barFirstDefault.series.find((s) => {
    return s.type === "line";
  })!;
  expect(barFirstDefault.curveType).toBe("linear");
  expect(barFirstDefault.lineProps(barFirstLine).type).toBe("linear");

  renderBar({
    ...BAR_BASELINE,
    series: [
      { renderAs: "line", key: "v" },
      { renderAs: "bar", key: "v", fillOpacity: 0.4 },
    ],
  });
  const lineFirstDefault = lastProps<CompositeMockProps>(
    mantineCompositeChartMock,
  );
  const lineFirstLine = lineFirstDefault.series.find((s) => {
    return s.type === "line";
  })!;
  const lineFirstBar = lineFirstDefault.series.find((s) => {
    return s.type === "bar";
  })!;
  expect(lineFirstDefault.curveType).toBe("linear");
  expect(lineFirstDefault.lineProps(lineFirstLine).type).toBe("linear");
  expect(lineFirstDefault.barProps(lineFirstBar).fillOpacity).toBe(0.4);

  renderBar({
    ...BAR_BASELINE,
    series: [
      { renderAs: "bar", key: "v" },
      { renderAs: "line", key: "v", curveType: "step" },
    ],
  });
  const barFirstStep = lastProps<CompositeMockProps>(mantineCompositeChartMock);
  const barFirstStepLine = barFirstStep.series.find((s) => {
    return s.type === "line";
  })!;
  expect(barFirstStep.lineProps(barFirstStepLine).type).toBe("step");

  renderBar({
    ...BAR_BASELINE,
    series: [
      { renderAs: "line", key: "v", curveType: "step" },
      { renderAs: "bar", key: "v" },
    ],
  });
  const lineFirstStep = lastProps<CompositeMockProps>(
    mantineCompositeChartMock,
  );
  const lineFirstStepLine = lineFirstStep.series.find((s) => {
    return s.type === "line";
  })!;
  expect(lineFirstStep.lineProps(lineFirstStepLine).type).toBe("step");
});

it("applies default linear and explicit step curve when bar and area share a field in either order", () => {
  type CompositeMockProps = {
    series: ReadonlyArray<{ name: string; type: string }>;
    areaProps: (s: { name: string; type: string }) => { type?: string };
  };

  renderBar({
    ...BAR_BASELINE,
    series: [
      { renderAs: "bar", key: "v" },
      { renderAs: "area", key: "v" },
    ],
  });
  const barFirstDefault = lastProps<CompositeMockProps>(
    mantineCompositeChartMock,
  );
  const barFirstArea = barFirstDefault.series.find((s) => {
    return s.type === "area";
  })!;
  expect(barFirstDefault.areaProps(barFirstArea).type).toBe("linear");

  renderBar({
    ...BAR_BASELINE,
    series: [
      { renderAs: "area", key: "v" },
      { renderAs: "bar", key: "v" },
    ],
  });
  const areaFirstDefault = lastProps<CompositeMockProps>(
    mantineCompositeChartMock,
  );
  const areaFirstArea = areaFirstDefault.series.find((s) => {
    return s.type === "area";
  })!;
  expect(areaFirstDefault.areaProps(areaFirstArea).type).toBe("linear");

  renderBar({
    ...BAR_BASELINE,
    series: [
      { renderAs: "bar", key: "v" },
      { renderAs: "area", key: "v", curveType: "step" },
    ],
  });
  const barFirstStep = lastProps<CompositeMockProps>(mantineCompositeChartMock);
  const barFirstStepArea = barFirstStep.series.find((s) => {
    return s.type === "area";
  })!;
  expect(barFirstStep.areaProps(barFirstStepArea).type).toBe("step");

  renderBar({
    ...BAR_BASELINE,
    series: [
      { renderAs: "area", key: "v", curveType: "step" },
      { renderAs: "bar", key: "v" },
    ],
  });
  const areaFirstStep = lastProps<CompositeMockProps>(
    mantineCompositeChartMock,
  );
  const areaFirstStepArea = areaFirstStep.series.find((s) => {
    return s.type === "area";
  })!;
  expect(areaFirstStep.areaProps(areaFirstStepArea).type).toBe("step");
});
