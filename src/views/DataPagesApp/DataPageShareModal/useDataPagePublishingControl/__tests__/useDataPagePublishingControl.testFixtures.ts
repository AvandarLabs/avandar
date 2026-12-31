import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import type { DataPage } from "$/models/DataPage/DataPage";

/** Mocked server verdict returned by the vanity slug validation hook. */
export type SlugVerdict =
  | { isValid: true }
  | { isValid: false; reason: "taken" };

/** Request payload captured by the mocked vanity slug validation hook. */
export type SlugValidationVariables = {
  slug: string;
  dataPageId: string;
  visibility: DataPage.Visibility;
};

/** Builds a minimal `DataPage.T` fixture with the given visibility flags. */
export function createTestDataPage(
  visibility: DataPage.Visibility,
  options: Readonly<{ isRestricted?: boolean }> = {},
): DataPage.T {
  return createPartialDoubleForTest<DataPage.T>({
    id: "11111111-2222-4333-8444-555555555555",
    workspaceId: "ws-1",
    name: "Q3 Revenue",
    slug: undefined,
    visibility,
    isPublic: visibility === "public",
    isRestricted: options.isRestricted ?? false,
    config: { content: [], root: {}, zones: {} },
  });
}
