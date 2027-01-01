import { describe, expect, it } from "vitest";
import { DataPageParsers } from "$/models/DataPage/DataPageParsers.ts";

const WEB_ROW = {
  id: "11111111-1111-4111-8111-111111111111",
  workspace_id: "22222222-2222-4222-8222-222222222222",
  owner_id: "33333333-3333-4333-8333-333333333333",
  owner_profile_id: "44444444-4444-4444-8444-444444444444",
  name: "Meals",
  description: null,
  slug: null,
  visibility: "draft",
  is_public: false,
  is_restricted: true,
  config: {},
  created_at: "2026-12-26T10:00:00+00:00",
  updated_at: "2026-12-26T10:00:00+00:00",
  snapshot_revision: null,
  snapshot_transition_kind: null,
  snapshot_transition_prior_revision: null,
  snapshot_transition_prior_visibility: null,
  snapshot_transition_revision: null,
  snapshot_transition_target_visibility: null,
} as const;

describe("DataPageParsers.fromDBReadToModelRead", () => {
  it("reads a desktop row as the same page as the web row", () => {
    const desktopRow = {
      ...WEB_ROW,
      is_public: 0,
      is_restricted: 1,
      config: "{}",
    };

    expect(DataPageParsers.fromDBReadToModelRead(desktopRow as never)).toEqual(
      DataPageParsers.fromDBReadToModelRead(WEB_ROW),
    );
  });

  it("reads a public unrestricted desktop page with its stored config", () => {
    const webRow = {
      ...WEB_ROW,
      visibility: "public" as const,
      is_public: true,
      is_restricted: false,
      config: { content: [{ type: "Text", props: { text: "Lunch" } }] },
    };
    const desktopRow = {
      ...webRow,
      is_public: 1,
      is_restricted: 0,
      config: JSON.stringify(webRow.config),
    };

    expect(DataPageParsers.fromDBReadToModelRead(desktopRow as never)).toEqual(
      DataPageParsers.fromDBReadToModelRead(webRow),
    );
  });

  it("keeps a web row's JSON-looking config string as text", () => {
    const page = DataPageParsers.fromDBReadToModelRead({
      ...WEB_ROW,
      config: "{}",
    });

    expect(page.config).toBe("{}");
  });

  it("keeps a desktop config it cannot read as text", () => {
    const desktopRow = {
      ...WEB_ROW,
      is_public: 0,
      is_restricted: 1,
      config: "{",
    };
    const page = DataPageParsers.fromDBReadToModelRead(desktopRow as never);

    expect(page.config).toBe("{");
  });
});
