import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { makeDataPagePublishAnalyticsEventFromDataPages } from "./makeDataPagePublishAnalyticsEventFromDataPages";
import type { DataPage } from "$/models/DataPage/DataPage";

function _makeDataPage(
  options: Readonly<{
    isPublic?: boolean;
    slug?: string | undefined;
    blockCount?: number;
    visibility?: DataPage.Visibility;
  }>,
): DataPage.T {
  const visibility =
    options.visibility ?? (options.isPublic ? "public" : "draft");
  return Model.make("DataPage", {
    id: "00000000-0000-4000-8000-000000000001" as DataPage.Id,
    name: "Sales overview",
    slug: options.slug,
    description: undefined,
    isPublic: visibility === "public",
    visibility,
    isRestricted: false,
    pageType: "dashboard",
    ownerId: "00000000-0000-4000-8000-000000000002" as DataPage.T["ownerId"],
    ownerProfileId:
      "00000000-0000-4000-8000-000000000003" as DataPage.T["ownerProfileId"],
    workspaceId:
      "00000000-0000-4000-8000-000000000004" as DataPage.T["workspaceId"],
    config: {
      root: { props: {} },
      content: Array.from({ length: options.blockCount ?? 0 }, () => {
        return { type: "HeadingBlock", props: {} };
      }),
    } as DataPage.T["config"],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  });
}

describe("makeDataPagePublishAnalyticsEventFromDataPages", () => {
  it("classifies a first publication", () => {
    const previousDataPage = _makeDataPage({
      isPublic: false,
      slug: undefined,
      blockCount: 1,
    });
    const updatedDataPage = _makeDataPage({
      isPublic: true,
      slug: "sales-overview",
      blockCount: 3,
    });

    expect(
      makeDataPagePublishAnalyticsEventFromDataPages({
        previousDataPage,
        updatedDataPage,
      }),
    ).toEqual({
      event: "data_page.published",
      payload: {
        dataPageId: updatedDataPage.id,
        blockCount: 3,
        hasVanitySlug: true,
        visibility: "public",
      },
    });
  });

  it.each([
    [undefined, "new-slug", "set"],
    ["old-slug", "new-slug", "set"],
    ["old-slug", undefined, "clear"],
    ["same-slug", "same-slug", "unchanged"],
  ] as const)(
    "classifies slug transition as %s -> %s",
    (previousSlug, updatedSlug, slugAction) => {
      const previousDataPage = _makeDataPage({
        isPublic: true,
        slug: previousSlug,
        blockCount: 2,
      });
      const updatedDataPage = _makeDataPage({
        isPublic: true,
        slug: updatedSlug,
        blockCount: 2,
      });

      expect(
        makeDataPagePublishAnalyticsEventFromDataPages({
          previousDataPage,
          updatedDataPage,
        }),
      ).toEqual({
        event: "data_page.share_settings_updated",
        payload: {
          dataPageId: updatedDataPage.id,
          slugAction,
          visibility: "public",
        },
      });
    },
  );

  it("reports a republish of a workspace dashboard as a settings update", () => {
    // This must branch on the previous visibility, not on whether the
    // data page is public: a public check is false for a workspace data page,
    // which would make every internal republish look like a first publish.
    const event = makeDataPagePublishAnalyticsEventFromDataPages({
      previousDataPage: _makeDataPage({ visibility: "workspace" }),
      updatedDataPage: _makeDataPage({ visibility: "workspace" }),
    });
    expect(event.event).toBe("data_page.share_settings_updated");
    expect(event.payload).toMatchObject({ visibility: "workspace" });
  });

  it("reports the first publish of a draft as a publish", () => {
    const event = makeDataPagePublishAnalyticsEventFromDataPages({
      previousDataPage: _makeDataPage({ visibility: "draft" }),
      updatedDataPage: _makeDataPage({ visibility: "public" }),
    });
    expect(event.event).toBe("data_page.published");
    expect(event.payload).toMatchObject({ visibility: "public" });
  });
});
