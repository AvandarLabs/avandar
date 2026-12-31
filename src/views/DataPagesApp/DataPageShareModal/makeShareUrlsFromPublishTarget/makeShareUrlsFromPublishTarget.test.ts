// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { makeShareUrlsFromPublishTarget } from "@/views/DataPagesApp/DataPageShareModal/makeShareUrlsFromPublishTarget/makeShareUrlsFromPublishTarget";
import type { DataPage } from "$/models/DataPage/DataPage";

const dataPageId = "11111111-2222-4333-8444-555555555555" as DataPage.Id;

describe("makeShareUrlsFromPublishTarget", () => {
  it("uses the global namespace for a public target", () => {
    expect(
      makeShareUrlsFromPublishTarget({
        workspaceSlug: "acme",
        dataPageId,
        slug: "q3-revenue",
        visibility: "public",
      }),
    ).toEqual({
      canonical: `${window.location.origin}/d/${dataPageId}`,
      vanity: `${window.location.origin}/d/q3-revenue`,
      pathPrefix: `${window.location.origin}/d/`,
    });
  });

  it("scopes both URLs to the workspace for a workspace target", () => {
    expect(
      makeShareUrlsFromPublishTarget({
        workspaceSlug: "acme",
        dataPageId,
        slug: "q3-revenue",
        visibility: "workspace",
      }),
    ).toEqual({
      canonical: `${window.location.origin}/acme/d/${dataPageId}`,
      vanity: `${window.location.origin}/acme/d/q3-revenue`,
      pathPrefix: `${window.location.origin}/acme/d/`,
    });
  });

  it("returns no vanity URL without a slug", () => {
    expect(
      makeShareUrlsFromPublishTarget({
        workspaceSlug: "acme",
        dataPageId,
        slug: undefined,
        visibility: "workspace",
      }).vanity,
    ).toBeUndefined();
  });
});
