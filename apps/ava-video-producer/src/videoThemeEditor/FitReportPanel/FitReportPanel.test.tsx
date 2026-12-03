import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { MantineProvider } from "@mantine/core";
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
    field: "Title",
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
  assert.match(html, /Motion \(0\)/);
  assert.match(html, /and 2 more/);
  assert.equal((html.match(/>Open</g) ?? []).length, 5);
  assert.match(html, /Needs 200 px, available 100 px/);
});
