/**
 * Tests per-period field controls and date-column validation in
 * `DatasetColumnMappingCreator`.
 */
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@/test-utils";
import { pickMantineSelectOption } from "@/test-utils/pickMantineSelectOption";
import {
  MISSING_DATE_COLUMN_MESSAGE,
  VISIT_DATE_COLUMN,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnMappingCreator/__tests__/DatasetColumnMappingCreator.fixtures";
import { CreatorHarness } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnMappingCreator/__tests__/DatasetColumnMappingCreator.harness";
import type { ConceptFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { FormType } from "@avandar/ui/hooks";

describe("DatasetColumnMappingCreator periods and date validation", () => {
  it("keeps a per-period field's values per month of the dataset's first date column", () => {
    let conceptForm: FormType<ConceptFormValues> | undefined;
    render(
      <CreatorHarness
        columnDataType="bigint"
        onForm={(form) => {
          conceptForm = form;
        }}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "Per period" }));

    expect(
      screen.getByRole("combobox", { name: "Date column for district" }),
    ).toHaveValue("visit_date");
    expect(
      screen.getByRole("combobox", { name: "Period for district" }),
    ).toHaveValue("Per month");
    expect(conceptForm?.getValues().datasetColumnAttributes[0]).toMatchObject({
      isArray: true,
      bucketGrain: "month",
      mappings: { datasetColumn: { bucketColumnId: VISIT_DATE_COLUMN.id } },
    });
  });

  it("asks which value to keep in each period of a per-period field", () => {
    render(<CreatorHarness columnDataType="bigint" />);

    fireEvent.click(screen.getByRole("radio", { name: "Per period" }));

    expect(
      screen.getByRole("combobox", {
        name: /In each period, if there are multiple district values/,
      }),
    ).toBeEnabled();
  });

  it("drops the period and date column when a per-period field keeps every value", () => {
    let conceptForm: FormType<ConceptFormValues> | undefined;
    render(
      <CreatorHarness
        columnDataType="bigint"
        onForm={(form) => {
          conceptForm = form;
        }}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "Per period" }));
    fireEvent.click(screen.getByRole("radio", { name: "Every value" }));

    expect(
      screen.queryByRole("combobox", { name: "Period for district" }),
    ).not.toBeInTheDocument();
    const attribute = conceptForm?.getValues().datasetColumnAttributes[0];
    expect(attribute?.isArray).toBe(true);
    expect(attribute?.bucketGrain).toBeUndefined();
    expect(attribute?.mappings.datasetColumn.bucketColumnId).toBeUndefined();
  });

  it("shows and stores the period picked for a per-period field", () => {
    let conceptForm: FormType<ConceptFormValues> | undefined;
    render(
      <CreatorHarness
        columnDataType="bigint"
        onForm={(form) => {
          conceptForm = form;
        }}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "Per period" }));
    pickMantineSelectOption("Period for district", "Per year");

    expect(
      screen.getByRole("combobox", { name: "Period for district" }),
    ).toHaveValue("Per year");
    expect(
      conceptForm?.getValues().datasetColumnAttributes[0]?.bucketGrain,
    ).toBe("year");
  });

  it("says why a per-period field with no date column cannot be saved", () => {
    let conceptForm: FormType<ConceptFormValues> | undefined;
    render(
      <CreatorHarness
        columnDataType="bigint"
        hasDateColumn={false}
        onForm={(form) => {
          conceptForm = form;
        }}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Per period" }));

    act(() => {
      conceptForm?.validate();
    });

    const dateColumn = screen.getByRole("combobox", {
      name: "Date column for district",
    });
    expect(dateColumn).toHaveAttribute("aria-invalid", "true");
    expect(dateColumn).toHaveAccessibleDescription(
      expect.stringContaining(MISSING_DATE_COLUMN_MESSAGE),
    );
    expect(screen.getByText(MISSING_DATE_COLUMN_MESSAGE)).toBeVisible();
  });

  it("clears the date column error once the field stops being per period", () => {
    let conceptForm: FormType<ConceptFormValues> | undefined;
    render(
      <CreatorHarness
        columnDataType="bigint"
        hasDateColumn={false}
        onForm={(form) => {
          conceptForm = form;
        }}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Per period" }));
    act(() => {
      conceptForm?.validate();
    });
    expect(screen.getByText(MISSING_DATE_COLUMN_MESSAGE)).toBeVisible();

    fireEvent.click(screen.getByRole("radio", { name: "Every value" }));

    expect(
      screen.queryByText(MISSING_DATE_COLUMN_MESSAGE),
    ).not.toBeInTheDocument();
    expect(conceptForm?.errors).toEqual({});
  });

  it("clears the date column error once a date column is chosen", () => {
    let conceptForm: FormType<ConceptFormValues> | undefined;
    render(
      <CreatorHarness
        columnDataType="bigint"
        onForm={(form) => {
          conceptForm = form;
        }}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Per period" }));
    act(() => {
      conceptForm?.setFieldValue(
        "datasetColumnAttributes.0.mappings.datasetColumn.bucketColumnId",
        undefined,
      );
      conceptForm?.validate();
    });
    expect(screen.getByText(MISSING_DATE_COLUMN_MESSAGE)).toBeVisible();

    pickMantineSelectOption("Date column for district", "visit_date");

    expect(
      screen.queryByText(MISSING_DATE_COLUMN_MESSAGE),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Date column for district" }),
    ).not.toHaveAttribute("aria-invalid", "true");
  });
});
