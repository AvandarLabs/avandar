import assert from "node:assert/strict";
import test from "node:test";
import { Text } from "../../graphics-common/Text";
import { StockRect } from "../../primitives/StockRect";
import { renderUnderCollector } from "../__tests__/textFitTestHelpers";
import { createTextFitCollector } from "./createTextFitCollector";

test("a shape painted after text does not change its fit", () => {
  const label = (
    <Text x={100} y={100} fit={{ slotId: "label", width: 400 }}>
      Hello world
    </Text>
  );
  const labelCollector = createTextFitCollector("demo");
  renderUnderCollector({
    themeId: "figtree-studio",
    children: label,
    collector: labelCollector,
  });
  const shapeCollector = createTextFitCollector("demo");
  const markup = renderUnderCollector({
    themeId: "figtree-studio",
    children: (
      <>
        {label}
        <StockRect
          x={100}
          y={70}
          width={200}
          height={40}
          stroke="black"
          fill="black"
        />
      </>
    ),
    collector: shapeCollector,
  });
  const labelReport = labelCollector.toReport("r");
  const shapeReport = shapeCollector.toReport("r");
  assert.ok(labelReport.layouts.label);
  assert.ok(shapeReport.layouts.label);
  assert.match(markup, /<rect\b/);
  assert.equal(shapeReport.ok, true);
  assert.deepEqual(shapeReport.layouts.label, labelReport.layouts.label);
});

test("Text reports a too-wide line to the collector and does not throw", () => {
  const collector = createTextFitCollector("demo");
  renderUnderCollector({
    themeId: "figtree-studio",
    children: (
      <Text
        x={100}
        y={100}
        fit={{ slotId: "label", fieldPath: ["label"], width: 20 }}
      >
        A long label here
      </Text>
    ),
    collector,
  });
  const report = collector.toReport("r");
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].slotId, "label");
  assert.equal(report.issues[0].item, "demo");
  assert.equal(report.issues[0].reason, "word-overflow");
  assert.deepEqual(report.issues[0].fieldPath, ["label"]);
});

test("Text passes when its fit width holds the measured run", () => {
  const collector = createTextFitCollector("demo");
  renderUnderCollector({
    themeId: "figtree-studio",
    children: (
      <Text x={100} y={100} fit={{ slotId: "label", width: 400 }}>
        A long label here
      </Text>
    ),
    collector,
  });
  const report = collector.toReport("r");
  assert.equal(report.ok, true);
  assert.ok(report.layouts.label);
});

test("a collector never changes classic markup", () => {
  const children = (
    <Text x={100} y={100} fit={{ slotId: "label", width: 400 }}>
      Hello
    </Text>
  );
  const collector = createTextFitCollector("demo");
  assert.equal(
    renderUnderCollector({ themeId: "classic", children: children, collector }),
    renderUnderCollector({ themeId: "classic", children: children }),
  );
});

test("the same slot sampled at several frames is reported once with its frames", () => {
  const collector = createTextFitCollector("demo");
  const children = (
    <Text x={100} y={100} fit={{ slotId: "label", width: 20 }}>
      A long label here
    </Text>
  );
  [0, 10].forEach((frame) => {
    collector.setFrame(frame);
    renderUnderCollector({
      themeId: "figtree-studio",
      children: children,
      collector,
    });
  });
  const report = collector.toReport("r");
  assert.equal(report.issues.length, 1);
  assert.deepEqual(
    collector.getIssueFrames().get("label|word-overflow"),
    [0, 10],
  );
});
