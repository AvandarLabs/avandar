import { notifications } from "@mantine/notifications";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import {
  COPY_ID,
  draftFixtureState,
  openSavedPage,
  causeSavedPageConflict,
  DATA_PAGE_ID,
  USER_ID,
  DataPageDocument,
} from "./savedPageOpeningFixture";

const COVER_FILE_ID = "11111111-1111-4111-8111-111111111111.png";
const LOGO_FILE_ID = "22222222-2222-4222-8222-222222222222.webp";

it.each([
  {
    action: "open",
    missingCount: 1,
    warning: "1 picture could not be copied. Choose it again on this page.",
  },
  {
    action: "open",
    missingCount: 2,
    warning: "2 pictures could not be copied. Choose them again on this page.",
  },
  {
    action: "leave",
    missingCount: 1,
    warning: "1 picture could not be copied. Choose it again there.",
  },
  {
    action: "leave",
    missingCount: 2,
    warning: "2 pictures could not be copied. Choose them again there.",
  },
])(
  "warns about $missingCount missing pictures above the link after choosing to $action",
  async ({ action, missingCount, warning }) => {
    const fileIds = [COVER_FILE_ID, LOGO_FILE_ID];
    const copyPictures = vi
      .spyOn(DataPagePictureClient, "copyAll")
      .mockResolvedValue(fileIds.slice(0, missingCount));
    const show = vi.spyOn(notifications, "show");
    const draft = DataPageDocument.makeEmpty();
    draftFixtureState.documentJson = {
      ...draft,
      header: {
        title: "Meals",
        cover: { picture: { fileId: COVER_FILE_ID }, alt: "Dining room" },
        logo: { picture: { fileId: LOGO_FILE_ID }, alt: "Meals logo" },
      },
    };
    const { router } = await openSavedPage();
    await screen.findByRole("textbox", { name: "Page title" });
    await causeSavedPageConflict("My edits");
    let control = screen.getByRole("button", { name: "Keep mine as a copy" });
    const ready = Promise.withResolvers<void>();
    if (action === "leave") {
      act(() => {
        void router.navigate({
          to: "/$workspaceSlug/dashboards",
          params: { workspaceSlug: "acme" },
        });
      });
      control = within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Keep mine as a copy",
      });
    } else {
      draftFixtureState.copyDraftRead = ready.promise;
      draftFixtureState.documentJson = {
        ...draft,
        header: { title: "Meals (copy)" },
      };
    }
    fireEvent.click(control);
    const opensCopy = action === "open";
    const destination = opensCopy
      ? `/acme/dashboards/edit/${COPY_ID}`
      : "/acme/dashboards";
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(destination);
    });
    if (opensCopy) {
      expect(screen.queryByText(warning)).toBeNull();
      ready.resolve();
      await screen.findByDisplayValue("Meals (copy)");
    } else {
      await screen.findByText("Dashboard list");
    }
    const title = opensCopy
      ? "This is your copy"
      : "Your version is saved as Meals (copy)";
    const titleElement = await screen.findByText(title);
    const warningElement = screen.getByText(warning);
    const link = screen.getByRole("link", {
      name: opensCopy ? "Open the original" : "Meals (copy)",
    });
    expect(link).toHaveAttribute(
      "href",
      `/acme/dashboards/edit/${opensCopy ? DATA_PAGE_ID : COPY_ID}`,
    );
    expect(titleElement.compareDocumentPosition(warningElement)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(warningElement.compareDocumentPosition(link)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ title, color: "warning", autoClose: 10_000 }),
    );
    expect(copyPictures).toHaveBeenCalledExactlyOnceWith({
      from: DATA_PAGE_ID,
      to: COPY_ID,
      fileIds,
      expectedAccountId: USER_ID,
    });
  },
);
