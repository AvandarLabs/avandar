import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { Button, MantineProvider } from "@mantine/core";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) {
      return {
        format: "module",
        shortCircuit: true,
        source: "export default {}",
      };
    }
    return nextLoad(url, context);
  },
});

test("shows five failing examples and links to each preview", async () => {
  const { FitReportPanel } = await import("./FitReportPanel");
  const issue = {
    item: "motion",
    scopePath: "stock:motion",
    field: "input.nodes.0.label",
    slotId: "title",
    tokenPath: "text.graphic.title",
    fontId: "figtreeStudio",
    instanceId: "500",
    reason: "word-overflow",
    message: "Too wide",
    required: 200,
    available: 100,
    fieldPath: [],
  } satisfies import("../../showcase/textFit/filmTextFit.types").FilmTextFitIssue;
  const failedExamples = Array.from({ length: 7 }, (_, index) => {
    return {
      id: `motion:${index}`,
      presetId: "motion",
      fixtureId: `${index}`,
      label: `Motion (${index})`,
      issues: [issue],
    };
  });
  const html = renderToStaticMarkup(
    <MantineProvider>
      <FitReportPanel
        currentFitIssues={[]}
        catalogReport={{
          revision: "one",
          total: 7,
          checked: 7,
          pending: 0,
          failed: 7,
          failedIds: failedExamples.map((example) => {
            return example.id;
          }),
          failedExamples,
          isComplete: true,
        }}
        savePolicy={{
          canSave: true,
          hasFitWarning: true,
          warningMessage: "Examples below do not fit",
        }}
        onOpenExample={() => {}}
      />
    </MantineProvider>,
  );
  const opened: string[][] = [];
  const tree = FitReportPanel({
    currentFitIssues: [],
    catalogReport: {
      revision: "one",
      total: 7,
      checked: 7,
      pending: 0,
      failed: 7,
      failedIds: failedExamples.map((example) => {
        return example.id;
      }),
      failedExamples,
      isComplete: true,
    },
    savePolicy: { canSave: true, hasFitWarning: true },
    onOpenExample: (preset, fixture) => {
      return opened.push([preset, fixture]);
    },
  });
  function clickOpen(node: React.ReactNode): void {
    React.Children.forEach(node, (child) => {
      if (
        !React.isValidElement<{
          children?: React.ReactNode;
          onClick?: () => void;
        }>(child)
      ) {
        return;
      }
      if (child.type === Button) {
        child.props.onClick?.();
      } else {
        clickOpen(child.props.children);
      }
    });
  }
  clickOpen(tree);
  assert.deepEqual(opened, [
    ["motion", "0"],
    ["motion", "1"],
    ["motion", "2"],
    ["motion", "3"],
    ["motion", "4"],
  ]);
  assert.match(html, /Motion \(0\)/);
  assert.match(html, /and 2 more/);
  assert.equal((html.match(/>Open</g) ?? []).length, 5);
  assert.doesNotMatch(html, /input\.nodes/);
  assert.match(html, /needs 200 px of width, only 100 px available/);
});
