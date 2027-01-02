import { setupI18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { I18nProvider } from "@lingui/react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@/test-utils";
import { WorkspaceLanguageOption } from "./WorkspaceLanguageOption";
import type { ReactNode } from "react";

describe("WorkspaceLanguageOption", () => {
  it("shows the right-to-left badge only for a right-to-left language", () => {
    const { rerender } = render(<WorkspaceLanguageOption code="ar" />);
    expect(screen.getByText("RTL")).toBeVisible();
    rerender(<WorkspaceLanguageOption code="en" />);
    expect(screen.queryByText("RTL")).not.toBeInTheDocument();
  });

  it("shows the direction badge in the active language", () => {
    const i18n = setupI18n({
      locale: "es",
      messages: { es: { [msg`RTL`.id]: "D a I" } },
    });
    render(<WorkspaceLanguageOption code="ar" />, {
      wrapper: ({ children }: { children: ReactNode }) => {
        return <I18nProvider i18n={i18n}>{children}</I18nProvider>;
      },
    });
    expect(screen.getByText("D a I")).toBeVisible();
  });
});
