import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { SaveStatus } from "@/views/DataPageView/page/PageBar/SaveStatus/SaveStatus";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

it("warns that reloading a page changed elsewhere loses unsaved changes", () => {
  const session = {
    isReadOnly: false,
    saving: { status: "stale", revision: 1 },
  } as DataPageEditorSession;
  const view = render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        <DataPageEditorSessionContext.Provider value={session}>
          <SaveStatus />
        </DataPageEditorSessionContext.Provider>
      </MantineProvider>
    </I18nProvider>,
  );
  expect(view.getByRole("status").textContent).toBe(
    "Not saved. This page was changed somewhere else. Copy anything you want to keep, then reload. Reloading loses your unsaved changes.",
  );
});
