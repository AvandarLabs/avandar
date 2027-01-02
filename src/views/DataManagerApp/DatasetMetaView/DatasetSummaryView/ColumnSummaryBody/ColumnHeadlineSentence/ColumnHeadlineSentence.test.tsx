import { setupI18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { describe, expect, it } from "vitest";
import { messages as spanishMessages } from "@/i18n/locales/es/messages";
import { render, screen } from "@/test-utils";
import { ColumnHeadlineSentence } from "./ColumnHeadlineSentence";
import type { ColumnSummary } from "@/clients/datasets/DatasetQueryClient";
import type { ReactNode } from "react";

const NUMERIC_SUMMARY: ColumnSummary = {
  type: "number",
  name: "Age",
  distinctValuesCount: 3,
  emptyValuesCount: 0,
  percentMissingValues: 0,
  mostCommonValue: { value: ["3"], count: 1 },
  minValue: 1,
  maxValue: 5,
  averageValue: 3,
  stdDev: 2,
};

describe("ColumnHeadlineSentence", () => {
  it("includes the standard deviation when it is finite", () => {
    render(
      <div data-testid="headline">
        <ColumnHeadlineSentence summary={NUMERIC_SUMMARY} totalRows={3} />
      </div>,
    );
    expect(screen.getByTestId("headline").textContent).toBe(
      "Ranges from 1 to 5, averaging 3 with a standard deviation of 2.",
    );
  });

  it("ends the sentence after the average when the deviation is unknown", () => {
    render(
      <div data-testid="headline">
        <ColumnHeadlineSentence
          summary={{ ...NUMERIC_SUMMARY, stdDev: NaN }}
          totalRows={3}
        />
      </div>,
    );
    expect(screen.getByTestId("headline").textContent).toBe(
      "Ranges from 1 to 5, averaging 3.",
    );
  });

  it("preserves the localized range and average when no deviation is available", () => {
    const i18n = setupI18n({
      locale: "es",
      messages: { es: spanishMessages },
    });
    render(
      <div data-testid="headline">
        <ColumnHeadlineSentence
          summary={{ ...NUMERIC_SUMMARY, stdDev: NaN }}
          totalRows={3}
        />
      </div>,
      {
        wrapper: ({ children }: { children: ReactNode }) => {
          return <I18nProvider i18n={i18n}>{children}</I18nProvider>;
        },
      },
    );
    expect(screen.getByTestId("headline").textContent).toBe(
      "Rangos de 1 a 5, promediando 3.",
    );
  });
});
