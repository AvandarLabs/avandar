/** Exercises choosing by keyboard from a list of values that is changing. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@/test-utils";
import {
  data,
  onChoose,
  openChip,
  renderFilterBar,
  resetFilterBarFixtures,
} from "./FilterBar.fixtures";

vi.mock("@tanstack/react-router", async (original) => {
  const { mockActorRoute } = await import("./FilterBar.mocks.fixtures");
  return { ...(await original<object>()), getRouteApi: mockActorRoute };
});
vi.mock("@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets", () => {
  return import("./FilterBar.mocks.fixtures");
});

beforeEach(resetFilterBarFixtures);

/**
 * Answers each search with its own values, and keeps back the answer to a
 * search for as long as it is held.
 */
function _answerSearches(
  answers: Readonly<Record<string, string[]>>,
): (search: string) => () => void {
  const held = new Map<string, Promise<void>>();
  vi.mocked(data.getFieldValues).mockImplementation(async ({ search = "" }) => {
    await held.get(search);
    return { values: answers[search] ?? [], hasMore: false };
  });
  return (search) => {
    const pending = Promise.withResolvers<void>();
    held.set(search, pending.promise);
    return pending.resolve;
  };
}

/** Opens the county list, and waits for its first values. */
async function _openList(): Promise<HTMLElement> {
  renderFilterBar();
  await openChip();
  await screen.findByRole("option", { name: "Alpine" });
  return screen.getByRole("combobox", { name: "Search County" });
}

async function _waitForRequest({
  search,
  afterCall = 0,
}: {
  search: string | undefined;
  afterCall?: number;
}): Promise<void> {
  await waitFor(() => {
    const requests = vi.mocked(data.getFieldValues).mock.calls.slice(afterCall);
    expect(requests).toContainEqual([expect.objectContaining({ search })]);
  });
}

/** Waits until the list holds the answer to what is in the box. */
async function _waitForAnswer(): Promise<void> {
  await waitFor(() => {
    return expect(screen.queryByLabelText("Loading")).not.toBeInTheDocument();
  });
}

/** Returns a spy that presses a key when the list's rows change. */
function _pressOnNextRows({
  search,
  key,
}: {
  search: HTMLElement;
  key: Readonly<{ key: string; code: string }>;
}): () => void {
  const press = vi.fn(() => {
    observer.disconnect();
    fireEvent.keyDown(search, key);
  });
  // Observe the rows so the key press happens before queued timers run.
  const observer = new MutationObserver(press);
  observer.observe(screen.getByRole("listbox"), {
    childList: true,
    subtree: true,
  });
  return press;
}

describe.each([
  ["Enter", { key: "Enter", code: "Enter" }],
  ["Space", { key: " ", code: "Space" }],
])("choosing with %s", (_, chooseKey) => {
  const arrow = { key: "ArrowDown", code: "ArrowDown" };

  it.each([
    { timing: "before the pause is over", waitsForRequest: false },
    { timing: "while the answer is on its way", waitsForRequest: true },
  ])(
    "chooses a value that was searched for, $timing",
    async ({ waitsForRequest }) => {
      const hold = _answerSearches({ "": ["Alpine", "Kern"], Kern: ["Kern"] });
      hold("Kern");
      const search = await _openList();
      fireEvent.change(search, { target: { value: "Kern" } });
      if (waitsForRequest) {
        await _waitForRequest({ search: "Kern" });
      }
      fireEvent.keyDown(search, arrow);
      fireEvent.keyDown(search, chooseKey);
      expect(onChoose.mock.calls).toEqual([["f1", { in: ["Kern"] }]]);
    },
  );

  it.each([
    { timing: "before the pause is over", waitsForRequest: false },
    { timing: "while the answer is on its way", waitsForRequest: true },
  ])(
    "chooses nothing when no value matches, $timing",
    async ({ waitsForRequest }) => {
      const hold = _answerSearches({ "": ["Alpine"], Kern: ["Kern"] });
      hold("Kern");
      const search = await _openList();
      fireEvent.change(search, { target: { value: "Kern" } });
      if (waitsForRequest) {
        await _waitForRequest({ search: "Kern" });
      }
      fireEvent.keyDown(search, arrow);
      fireEvent.keyDown(search, chooseKey);
      expect(onChoose).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["the marked value when it moves", ["Alpine", "Kern"], [["Kern"]]],
    ["nothing when the marked value goes", ["Alpine", "Yolo"], []],
  ])("chooses %s as the list arrives", async (__, fullList, chosen) => {
    const answers = { "": ["Alpine", "Kern"], Kern: ["Kern"] };
    const hold = _answerSearches(answers);
    const search = await _openList();
    fireEvent.change(search, { target: { value: "Kern" } });
    await _waitForRequest({ search: "Kern" });
    await _waitForAnswer();
    answers[""] = fullList;
    const release = hold("");
    const priorCalls = vi.mocked(data.getFieldValues).mock.calls.length;
    fireEvent.change(search, { target: { value: "" } });
    fireEvent.keyDown(search, arrow);
    await _waitForRequest({ search: undefined, afterCall: priorCalls });
    const pressed = _pressOnNextRows({ search, key: chooseKey });
    release();
    await waitFor(() => {
      return expect(pressed).toHaveBeenCalled();
    });
    expect(onChoose.mock.calls).toEqual(
      chosen.map((values) => {
        return ["f1", { in: values }];
      }),
    );
    // A screen reader is told of the marked value, and of none once it is gone.
    await waitFor(() => {
      const marked = screen.queryByRole("option", { name: "Kern" });
      return expect(search.getAttribute("aria-activedescendant")).toBe(
        marked?.id ?? null,
      );
    });
  });
});

it("keeps a value the answer matched in its own way", async () => {
  _answerSearches({ "": ["Alpine"], istanbul: ["İstanbul"] });
  const search = await _openList();
  fireEvent.change(search, { target: { value: "istanbul" } });
  await _waitForRequest({ search: "istanbul" });
  await _waitForAnswer();
  expect(screen.getByRole("option", { name: "İstanbul" })).toBeInTheDocument();
});
