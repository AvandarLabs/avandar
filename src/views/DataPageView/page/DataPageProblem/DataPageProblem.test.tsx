import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { SUPPORT_EMAIL } from "$/config/GlobalAppConfig";
import { i18n } from "@/i18n/i18n";
import { DataPageProblem } from "@/views/DataPageView/page/DataPageProblem/DataPageProblem";

it("tells someone with an unreadable page whom to email for help", () => {
  const view = render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        <DataPageProblem reason="invalid" />
      </MantineProvider>
    </I18nProvider>,
  );
  expect(
    view.getByText(
      `This page can't be opened because its saved copy can't be read. Nothing in it was changed. Email ${SUPPORT_EMAIL} for help with it.`,
    ),
  ).toBeTruthy();
});
