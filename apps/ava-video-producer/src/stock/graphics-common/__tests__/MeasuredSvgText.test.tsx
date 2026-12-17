import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderUnderCollector } from "../../textFit/__tests__/textFitTestHelpers";
import { createTextFitCollector } from "../../textFit/createTextFitCollector/createTextFitCollector";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { MeasuredSvgText } from "../MeasuredSvgText";
import type { ComponentProps, ReactElement, ReactNode, SVGProps } from "react";

type PainterProps = Omit<
  ComponentProps<typeof MeasuredSvgText>,
  "children" | "role" | "fit"
>;
type NativeText = ComponentProps<typeof MeasuredSvgText>["children"];

const FIT = {
  slotId: "sample",
  fieldPath: ["rows", 0, "value"],
  bounds: { x: 80, y: 60, width: 200, height: 60 },
};

function _createText(props: SVGProps<SVGTextElement>): NativeText {
  return createElement("text", {
    x: 100,
    y: 100,
    fontSize: 20,
    "data-native": "sample",
    ...props,
  });
}

function _draw({
  children,
  themeId = "figtree-studio",
}: Readonly<{ children: ReactNode; themeId?: string }>): string {
  return renderUnderCollector({ themeId, children });
}

function _wrap({
  element,
  props = {},
}: Readonly<{ element: NativeText; props?: PainterProps }>): ReactElement {
  return createElement(MeasuredSvgText, {
    role: "value",
    fit: FIT,
    ...props,
    children: element,
  });
}

function _assertClassicUnchanged({
  element,
  props,
}: Readonly<{ element: NativeText; props: PainterProps }>): void {
  assert.equal(
    _draw({ children: _wrap({ element, props }), themeId: "classic" }),
    _draw({ children: element, themeId: "classic" }),
  );
}

function _getAdvance(letterSpacing: number): number {
  const collector = createTextFitCollector("sample", getTextFitInsideOwnBounds);
  const element = _createText({ letterSpacing, children: "Wide" });
  const props = { nativePresentation: { letterSpacing } };
  renderUnderCollector({
    themeId: "figtree-studio",
    collector,
    children: _wrap({ element, props }),
  });
  _assertClassicUnchanged({ element, props });
  const layout = collector.toReport().layouts.sample;
  assert.equal(layout?.profile, "generic");
  assert.equal(layout.layout.lines[0]?.run.tracking, letterSpacing);
  return layout.layout.lines[0]?.run.advance ?? NaN;
}

function _getTextContent(markup: string): string {
  return markup.replace(/<[^>]*>/gu, "");
}

test("native text advance grows by pixels per gap at two animated spacings", () => {
  const baseAdvance = _getAdvance(0);
  assert.equal(_getAdvance(2) - baseAdvance, 6);
  assert.equal(_getAdvance(4) - baseAdvance, 12);
});

test("leading, doubled and trailing spaces survive with xml:space preserve", () => {
  const text = " A  B ";
  const nativePresentation = { xmlSpace: "preserve" } as const;
  const element = _createText({ ...nativePresentation, children: text });
  const props = { nativePresentation };
  _assertClassicUnchanged({ element, props });
  const markup = _draw({ children: _wrap({ element, props }) });
  assert.match(markup, /<text[^>]+xml:space="preserve"/u);
  assert.equal(_getTextContent(markup), text);
});

test("the accessible label can differ from the painted run", () => {
  const nativePresentation = { "aria-label": "A B" };
  const element = _createText({ ...nativePresentation, children: "A·B" });
  const props = { nativePresentation };
  _assertClassicUnchanged({ element, props });
  const markup = _draw({ children: _wrap({ element, props }) });
  assert.match(markup, /<text[^>]+aria-label="A B"/u);
  assert.equal(_getTextContent(markup), "A·B");
});

test("animated opacity appears on the painted text element", () => {
  const nativePresentation = { opacity: 0.4 };
  const element = _createText({ ...nativePresentation, children: "Fade" });
  const props = { nativePresentation };
  _assertClassicUnchanged({ element, props });
  assert.match(
    _draw({ children: _wrap({ element, props }) }),
    /<text[^>]+opacity="0.4"/u,
  );
});

test("translated native text outside the canvas reports its authored field", () => {
  const element = _createText({ children: "Label" });
  const props = { offset: { x: 850, y: 0 } };
  _assertClassicUnchanged({ element, props });
  assert.match(_draw({ children: _wrap({ element }) }), /<tspan[^>]+x="100"/u);
  assert.throws(() => {
    return _draw({ children: _wrap({ element, props }) });
  }, /sample: word-overflow \(field rows\.0\.value\)/u);

  const collector = createTextFitCollector("sample", getTextFitInsideOwnBounds);
  const markup = renderUnderCollector({
    themeId: "figtree-studio",
    collector,
    children: _wrap({ element, props }),
  });
  assert.doesNotMatch(markup, /<text\b/u);
  const [issue] = collector.toReport().issues;
  assert.equal(issue?.slotId, FIT.slotId);
  assert.deepEqual(issue?.fieldPath, FIT.fieldPath);
});
