import { describe, expect, it } from "vitest";
import { chooseOnlyMeAccess } from "@/components/permissions/ShareResourceModal/__tests__/generalAccessActions.testHelpers";
import { fireEvent, screen } from "@/test-utils";
import {
  answerReplaceUrl,
  chooseRestrictedAccess,
  DASHBOARD_ID,
  getUrlField,
  openShareModal,
  publish,
  saveUrlPath,
  typeUrlPath,
  unpublish,
  waitForUrlCheck,
} from "./publishedUrlEdit.testHelpers";

function _pressFooter(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

async function _refuseUrlPath(path: string): Promise<void> {
  await saveUrlPath(path);
  await answerReplaceUrl("Cancel");
}

async function _replaceUrlPath(path: string): Promise<void> {
  await saveUrlPath(path);
  await answerReplaceUrl("Replace URL");
}

describe("editing the URL of a published dashboard", () => {
  it.each([
    {
      edit: "a replacement refused with Cancel",
      typedPath: "second-dash",
      makeEdit: async () => {
        await _refuseUrlPath("second-dash");
      },
    },
    {
      edit: "a replacement refused with Escape",
      typedPath: "second-dash",
      makeEdit: async () => {
        await saveUrlPath("second-dash");
        await answerReplaceUrl("Escape");
      },
    },
    {
      edit: "a refused clear",
      typedPath: "",
      makeEdit: async () => {
        await _refuseUrlPath("");
      },
    },
    {
      edit: "a replacement that was never saved",
      typedPath: "second-dash",
      makeEdit: async () => {
        await typeUrlPath("second-dash");
      },
    },
    {
      edit: "a clear that was never saved",
      typedPath: "",
      makeEdit: async () => {
        await typeUrlPath("");
      },
    },
    {
      edit: "a refusal that follows a confirmed one",
      typedPath: "third-dash",
      makeEdit: async () => {
        await _replaceUrlPath("second-dash");
        await _refuseUrlPath("third-dash");
      },
    },
  ])(
    "publishes nothing and keeps the typed path after $edit",
    async ({ typedPath, makeEdit }) => {
      await openShareModal({ slug: "first-dash" });
      await makeEdit();

      _pressFooter("Update & republish");

      expect(publish).not.toHaveBeenCalled();
      expect(getUrlField()).toHaveValue(typedPath);
    },
  );

  it("says how to continue while a URL change is unfinished", async () => {
    await openShareModal({ slug: "first-dash" });
    await _refuseUrlPath("second-dash");

    expect(
      screen.getByRole("button", { name: "Update & republish" }),
    ).toHaveAccessibleDescription(
      "Save or cancel your custom URL change before publishing.",
    );
  });

  it('holds "Make internal" while a refused URL replacement is unfinished', async () => {
    await openShareModal({ slug: "first-dash", visibility: "public" });
    await _refuseUrlPath("second-dash");
    await chooseRestrictedAccess();

    _pressFooter("Make internal");

    expect(publish).not.toHaveBeenCalled();
  });

  it.each([
    {
      sent: "the live path",
      edit: "no edit",
      slug: "first-dash",
      makeEdit: async () => {
        await waitForUrlCheck();
      },
      sentSlug: { action: "set", value: "first-dash" },
    },
    {
      sent: "the live path",
      edit: "opening the editor only",
      slug: "first-dash",
      makeEdit: async () => {
        await typeUrlPath("first-dash");
      },
      sentSlug: { action: "set", value: "first-dash" },
    },
    {
      sent: "the live path",
      edit: "typing it in another letter case",
      slug: "first-dash",
      makeEdit: async () => {
        await typeUrlPath("First Dash");
      },
      sentSlug: { action: "set", value: "first-dash" },
    },
    {
      sent: "the live path",
      edit: "typing it back after a refusal",
      slug: "first-dash",
      makeEdit: async () => {
        await _refuseUrlPath("second-dash");
        await typeUrlPath("first-dash");
      },
      sentSlug: { action: "set", value: "first-dash" },
    },
    {
      sent: "the live path",
      edit: "cancelling the edit after a refusal",
      slug: "first-dash",
      makeEdit: async () => {
        await _refuseUrlPath("second-dash");
        fireEvent.click(
          screen.getByRole("button", { name: "Cancel URL change" }),
        );
        await waitForUrlCheck();
      },
      sentSlug: { action: "set", value: "first-dash" },
    },
    {
      sent: "the new path",
      edit: "confirming a replacement",
      slug: "first-dash",
      makeEdit: async () => {
        await _replaceUrlPath("second-dash");
      },
      sentSlug: { action: "set", value: "second-dash" },
    },
    {
      sent: "the new path",
      edit: "refusing, then confirming it",
      slug: "first-dash",
      makeEdit: async () => {
        await _refuseUrlPath("second-dash");
        await _replaceUrlPath("second-dash");
      },
      sentSlug: { action: "set", value: "second-dash" },
    },
    {
      sent: "no custom path",
      edit: "confirming a clear",
      slug: "first-dash",
      makeEdit: async () => {
        await _replaceUrlPath("");
      },
      sentSlug: { action: "clear" },
    },
    {
      sent: "a first custom path",
      edit: "typing it without saving",
      slug: undefined,
      makeEdit: async () => {
        await typeUrlPath("a-dash");
      },
      sentSlug: { action: "set", value: "a-dash" },
    },
  ])("publishes $sent after $edit", async ({ slug, makeEdit, sentSlug }) => {
    await openShareModal({ slug });
    await makeEdit();

    _pressFooter("Update & republish");

    expect(publish).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ slug: sentSlug }),
    );
  });

  it("still unpublishes while a URL change is unfinished", async () => {
    await openShareModal({ slug: "first-dash" });
    await _refuseUrlPath("second-dash");
    await chooseOnlyMeAccess();

    _pressFooter("Unpublish");

    expect(unpublish).toHaveBeenCalledWith({ dashboardId: DASHBOARD_ID });
  });

  // Once unpublished, the editor's Save and Cancel buttons are gone, so a
  // block that needs them could never be cleared.
  it("publishes again after unpublishing with a URL change unfinished", async () => {
    await openShareModal({ slug: "first-dash" });
    await _refuseUrlPath("second-dash");
    await chooseOnlyMeAccess();
    _pressFooter("Unpublish");
    await chooseRestrictedAccess();

    _pressFooter("Publish to workspace");

    expect(publish).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        visibility: "workspace",
        slug: { action: "set", value: "second-dash" },
      }),
    );
  });
});
