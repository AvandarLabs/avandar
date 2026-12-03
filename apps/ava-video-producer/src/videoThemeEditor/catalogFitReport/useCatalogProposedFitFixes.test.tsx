import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { MantineProvider } from "@mantine/core";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { stockContracts } from "../../stock/registry/stockContracts";
import { makeVideoThemeLibraryFromDocuments } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { EMPTY_THEME_DRAFT, ThemeDrafts } from "../ThemeDrafts/ThemeDrafts";
import { makeCatalogFitFixturesFromContracts } from "./makeCatalogFitFixturesFromContracts";
import { useCatalogProposedFitFixes } from "./useCatalogProposedFitFixes";
import type { ProposedFitFix } from "../FontFitStatus/proposedFitFixes/proposedFitFixes.types";

registerHooks({
  load(url, context, next) {
    if (url.endsWith(".css")) {
      return {
        format: "module",
        shortCircuit: true,
        source: "export default {}",
      };
    }
    return next(url, context);
  },
});

test("a verified catalog fix clears failing examples when applied", async () => {
  const dom = new JSDOM("<div id=root></div>");
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { FitReportPanel } = await import("../FitReportPanel/FitReportPanel");
  const library = makeVideoThemeLibraryFromDocuments([]);
  const themeId = "figtree-studio";
  const draft = ThemeDrafts.setTokenInDraft({
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    tokenPath: "text.graphic.choice",
    value: {
      family: "$atomic.fontFamily.primary",
      size: "$fontSizes.28",
      weight: "$atomic.fontWeight.regular",
      color: "$color.text",
    },
  });
  const makeFixtures = (candidateDraft: typeof draft) => {
    return makeCatalogFitFixturesFromContracts({
      library,
      themeId,
      draft: candidateDraft,
      revision: "test",
      contracts: { "decision-fork": stockContracts["decision-fork"] },
      excludeLegacyScriptStressFixtures: true,
    });
  };
  const fixture = makeFixtures(draft)[0];
  const issues = fixture.check();
  assert.ok(issues.length);
  const { check: _check, ...identity } = fixture;
  const report = {
    revision: "test",
    total: 1,
    checked: 1,
    pending: 0,
    failed: 1,
    failedIds: [fixture.id],
    failedExamples: [{ ...identity, issues }],
    isComplete: true,
  };
  let fixes: ProposedFitFix[] = [];
  let appliedDraft: typeof draft | undefined;
  function Probe() {
    fixes = useCatalogProposedFitFixes({ library, themeId, draft, report });
    return (
      <MantineProvider>
        <FitReportPanel
          currentFitIssues={[]}
          catalogReport={report}
          catalogFixes={fixes}
          savePolicy={{ canSave: true, hasFitWarning: true }}
          onApplyFix={(fix) => {
            appliedDraft = fix.draft;
          }}
        />
      </MantineProvider>
    );
  }
  const root = createRoot(document.getElementById("root")!);
  await act(async () => {
    root.render(<Probe />);
  });
  assert.ok(fixes.length);
  assert.equal(fixes[0].isVerifiedFix, false);
  for (
    let tries = 0;
    tries < 100 &&
    !fixes.some((fix) => {
      return fix.isVerifiedFix;
    });
    tries += 1
  ) {
    await act(async () => {
      await new Promise((resolve) => {
        return setTimeout(resolve, 50);
      });
    });
  }
  const fix = fixes.find((candidate) => {
    return candidate.isVerifiedFix;
  });
  assert.ok(fix);
  const button = document.querySelector<HTMLButtonElement>(
    `[data-proposed-fix="${fix.id}"]`,
  );
  assert.ok(button);
  await act(async () => {
    button.click();
  });
  assert.ok(appliedDraft);
  assert.equal(
    makeFixtures(appliedDraft)
      .find((item) => {
        return item.id === fixture.id;
      })
      ?.check().length,
    0,
  );
  await act(async () => {
    root.unmount();
  });
  dom.window.close();
});
