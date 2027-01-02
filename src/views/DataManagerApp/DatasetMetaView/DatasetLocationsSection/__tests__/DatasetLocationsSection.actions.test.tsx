import { prop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DATASET_ID,
  settle,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { fireEvent, screen } from "@/test-utils";
import {
  FIND_BUTTON,
  renderKnownSection,
  renderLauncher,
  renderSection,
  REVIEW_BUTTON,
  sectionMocks,
  setUpSectionTest,
  SETTINGS_BUTTON,
  settleModalImport,
  tearDownSectionTest,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/__tests__/DatasetLocationsSection.fixtures";

beforeEach(() => {
  setUpSectionTest();
});

afterEach(tearDownSectionTest);

describe("the actions of DatasetLocationsSection", () => {
  it.each([
    { button: SETTINGS_BUTTON, initialStep: "setup" },
    { button: FIND_BUTTON, initialStep: "confirm" },
  ])(
    "opens Find locations at $initialStep from $button.name",
    async ({ button, initialStep }) => {
      await renderKnownSection();
      expect(sectionMocks.openModal).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", button));
      await settleModalImport();

      expect(sectionMocks.openModal).toHaveBeenCalledExactlyOnceWith({
        datasetId: DATASET_ID,
        initialStep,
        onRunStarted: expect.any(Function),
      });
    },
  );

  it.each([SETTINGS_BUTTON, FIND_BUTTON])(
    "says how to go on when Find locations cannot be opened from $name",
    async (button) => {
      sectionMocks.openModal.mockImplementation(() => {
        throw new Error("Made-up load failure");
      });
      await renderKnownSection();

      fireEvent.click(screen.getByRole("button", button));
      await settleModalImport();

      expect(
        await screen.findByText("Find locations could not open"),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Check your internet connection, then try again. If it keeps failing, reload the page.",
        ),
      ).toBeInTheDocument();
    },
  );

  it("shows no review action unless it gets one", async () => {
    renderSection();
    await screen.findByText("3 addresses");

    expect(screen.queryByRole("button", REVIEW_BUTTON)).not.toBeInTheDocument();
  });

  it.each([
    { who: "someone who cannot edit the dataset", state: { canEdit: false } },
    {
      who: "someone whose rights are still being read",
      state: { isPermissionLoading: true },
    },
    { who: "the desktop app", state: { isDesktopHost: true } },
  ])("leaves $who only the facts and the review", async ({ state }) => {
    Object.assign(sectionMocks, state);
    renderSection({
      reviewAction: <button type="button">Review locations</button>,
    });

    await screen.findByText("3 addresses");
    await screen.findByText("37 addresses are not located yet");
    await settle();

    expect(
      screen.getAllByRole("button", { hidden: true }).map(prop("textContent")),
    ).toEqual(["Review locations"]);
  });

  it.each([SETTINGS_BUTTON, FIND_BUTTON])(
    "opens nothing from $name while offline",
    async (button) => {
      sectionMocks.isOnline = false;
      renderSection();

      fireEvent.click(await screen.findByRole("button", button));
      await settleModalImport();

      expect(sectionMocks.openModal).not.toHaveBeenCalled();
    },
  );

  // The disabled buttons swallow a press too, so this asks for the window.
  it("opens nothing offline, however it is asked to", async () => {
    sectionMocks.isOnline = false;
    const { result } = renderLauncher();

    result.current.launch("confirm");
    await settleModalImport();

    expect(sectionMocks.openModal).not.toHaveBeenCalled();
  });

  it("opens nothing once the app turns out to run on the desktop", async () => {
    await renderKnownSection();
    sectionMocks.isDesktopHost = true;

    fireEvent.click(screen.getByRole("button", FIND_BUTTON));
    await settleModalImport();

    expect(sectionMocks.openModal).not.toHaveBeenCalled();
  });
});
