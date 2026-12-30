import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import type { DataPage } from "$/models/DataPage/DataPage";

/** Reads the data page through the editor route's real loader. */
export async function openDataPageEditorRoute(
  dataPageId: DataPage.Id,
): Promise<{ dataPage: DataPage.T }> {
  const { Route } =
    await import("@/routes/_auth/$workspaceSlug/dashboards/edit/$dataPageId");
  const { loader } = Route.options;
  if (typeof loader !== "function") {
    throw new Error("The dashboard editor route must define a loader.");
  }
  const context = createPartialDoubleForTest<Parameters<typeof loader>[0]>({
    params: { workspaceSlug: "test", dataPageId },
  });
  return await loader(context);
}
