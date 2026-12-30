/** A chart's settings keep only its current query. */
import { expect, it } from "vitest";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageGenericData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { V1_AvaPageData } from "@/views/DashboardApp/AvaPage/migrations/AvaPageDataMigrationV1/AvaPageDataMigrationV1.types";

const VERSION_1_PAGE: V1_AvaPageData = {
  root: {
    props: {
      title: "Cases",
      author: "",
      publishedAt: "",
      subtitle: "",
      horizontalPadding: "md",
      verticalPadding: "lg",
      containerMaxWidth: { unit: "%", value: 100 },
      isAuthorHidden: false,
      isPublishedAtHidden: false,
      isSubtitleHidden: false,
      isTitleHidden: false,
      schemaVersion: 1,
    },
  },
  content: [
    {
      type: "DataViz",
      props: {
        id: "chart",
        nlQuery: {
          prompt: "Cases by week",
          rawSql: "select 2",
          generations: [{ prompt: "Cases", rawSql: "select 1" }],
        },
      },
    },
  ],
};

/** The `dashboards` row a save of `config` leaves behind. */
function _makeSavedRow(config: Dashboard.T["config"]): Dashboard.T<"DBRead"> {
  const { config: savedConfig = {} } =
    DashboardParsers.fromModelUpdateToDBUpdate({ config });
  return {
    config: savedConfig,
    created_at: "2026-01-01T00:00:00+00:00",
    description: null,
    id: "11111111-1111-4111-8111-111111111111",
    is_public: false,
    is_restricted: false,
    name: "Cases",
    owner_id: "22222222-2222-4222-8222-222222222222",
    owner_profile_id: "33333333-3333-4333-8333-333333333333",
    slug: null,
    snapshot_revision: null,
    snapshot_transition_kind: null,
    snapshot_transition_prior_revision: null,
    snapshot_transition_prior_visibility: null,
    snapshot_transition_revision: null,
    snapshot_transition_target_visibility: null,
    updated_at: "2026-01-01T00:00:00+00:00",
    visibility: "draft",
    workspace_id: "44444444-4444-4444-8444-444444444444",
  };
}

it("a chart's settings keep only its current query when a version 1 dashboard is saved and opened again", () => {
  const upgraded = upgradeAvaPageData(VERSION_1_PAGE as AvaPageGenericData);
  const saved = DashboardParsers.fromDBReadToModelRead(
    _makeSavedRow(upgraded as Dashboard.T["config"]),
  );
  const reopened = upgradeAvaPageData(saved.config as AvaPageGenericData);
  expect(reopened.root.props?.schemaVersion).toBe(5);
  expect(reopened.content).toMatchObject([
    {
      type: "DataViz",
      props: {
        id: "chart",
        nlQuery: {
          prompt: "Cases by week",
          rawSql: "select 2",
          generations: [],
        },
        vizType: "table",
      },
    },
  ]);
});
