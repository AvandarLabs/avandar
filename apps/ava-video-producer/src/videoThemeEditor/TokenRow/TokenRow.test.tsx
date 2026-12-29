import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { MantineProvider } from "@mantine/core";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { DraftThemeResolution } from "../DraftThemeResolution/DraftThemeResolution";
import { EMPTY_THEME_DRAFT } from "../ThemeDrafts/ThemeDrafts";
import { TokenEditorContext } from "../TokenEditorContext";
import { TokenRows } from "../TokenRows/TokenRows";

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
test("catalog failure highlights its token row and names its example", async () => {
  const { TokenRow } = await import("./TokenRow");
  const scope = { kind: "theme" } as const;
  const resolved = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    draft: EMPTY_THEME_DRAFT,
    scope,
  });
  assert.ok(resolved.ok);
  const rows = TokenRows.listTokenRows({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    draft: EMPTY_THEME_DRAFT,
    scope,
    merged: resolved.merged,
    theme: resolved.theme,
  });
  const row = rows.find(propEq("path", "text.graphic.label"));
  assert.ok(row);
  const issue = {
    item: "decision-fork",
    scopePath: "stock:decision-fork",
    slotId: "label",
    field: "input.label",
    fieldPath: ["input", "label"],
    tokenPath: row.path,
    fontId: "jetbrainsMono",
    instanceId: "400",
    reason: "word-overflow" as const,
    message: "Too wide",
  };
  const context = {
    scope,
    rows,
    theme: resolved.theme,
    issues: [],
    fitIssues: [issue],
    swatches: [],
    item: {
      id: "network-graph",
      scopeLabel: "This motion",
      name: "This motion",
      surface: "graphic" as const,
    },
    setToken: () => {},
    setCustomValue: () => {},
    resetToken: () => {},
  };
  const html = renderToStaticMarkup(
    <MantineProvider>
      <TokenEditorContext.Provider value={context}>
        <TokenRow row={row} />
      </TokenEditorContext.Provider>
    </MantineProvider>,
  );
  assert.match(html, /data-token-has-issue="true"/);
  assert.match(html, /Choose one branch/);
  assert.doesNotMatch(html, /this animation/i);
});
