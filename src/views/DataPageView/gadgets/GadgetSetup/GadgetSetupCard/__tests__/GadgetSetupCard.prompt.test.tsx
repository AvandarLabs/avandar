import { expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import {
  drawGadgetSetup,
  gadgetSetupMock,
  initialChartSettings,
} from "./GadgetSetupCard.fixtures";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactElement } from "react";

// The shared fixture registers mocks before these subjects are loaded.
const { useNLPQuery } =
  await import("@/views/DataExplorerApp/QueryForm/useNLPQuery");
const { ChartGadgetSettings } =
  await import("../../../ChartGadget/ChartGadgetSettings");
const { GadgetSetupCard } = await import("../GadgetSetupCard");

it("keeps the failed question and reports inline, then replaces the plain choices on success", async () => {
  const onChange = vi.fn();
  drawGadgetSetup({
    element: (
      <ChartGadgetSettings
        settings={initialChartSettings}
        onChange={onChange}
      />
    ),
  });
  gadgetSetupMock.generate
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ sql: "SELECT 2" });
  fireEvent.click(
    screen.getByRole("button", { name: "Ask in your own words" }),
  );
  const input = screen.getByRole("textbox", { name: "Your question" });
  fireEvent.change(input, { target: { value: "Which counties?" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "We couldn't turn this into a chart. Try other words, or choose data instead.",
  );
  expect(input).toHaveValue("Which counties?");
  expect(gadgetSetupMock.notice).not.toHaveBeenCalled();
  expect(gadgetSetupMock.log).toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
  await waitFor(() => {
    return expect(onChange).toHaveBeenCalledTimes(1);
  });
  expect(onChange.mock.lastCall?.[0]).toEqual({
    columns: initialChartSettings.columns,
    query: { sql: "SELECT 2", question: "Which counties?" },
  });
});

it("keeps the general notice for authors in the existing editor", async () => {
  function EditorButton(): ReactElement {
    const [ask] = useNLPQuery({
      workspaceId: "workspace" as Workspace.Id,
      onSuccess: vi.fn(),
    });
    return (
      <button
        onClick={() => {
          return ask({ prompt: "question" });
        }}
      >
        Ask
      </button>
    );
  }
  gadgetSetupMock.generate.mockRejectedValueOnce(new Error("offline"));
  drawGadgetSetup({ element: <EditorButton /> });
  fireEvent.click(screen.getByText("Ask"));
  await waitFor(() => {
    return expect(gadgetSetupMock.notice).toHaveBeenCalledTimes(1);
  });
});

it("can stop a pending question without a late answer changing the chart", async () => {
  const deferred = Promise.withResolvers<{ sql: string }>();
  gadgetSetupMock.generate.mockReturnValueOnce(deferred.promise);
  const onChange = vi.fn();
  drawGadgetSetup({
    element: <GadgetSetupCard kind="chart" onChange={onChange} />,
  });
  fireEvent.click(screen.getByText("Ask in your own words"));
  const field = screen.getByRole("textbox", { name: "Your question" });
  fireEvent.change(field, { target: { value: "How many?" } });
  fireEvent.click(screen.getByText("Ask"));
  await waitFor(() => {
    return expect(gadgetSetupMock.generate).toHaveBeenCalled();
  });
  expect(field).toHaveAttribute("readonly");
  fireEvent.click(screen.getByText("Stop"));
  expect(gadgetSetupMock.generate.mock.lastCall?.[0].signal.aborted).toBe(true);
  deferred.resolve({ sql: "SELECT 2" });
  await act(async () => {
    await deferred.promise;
  });
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Ask" })).toBeEnabled();
});

it("hides asking in words while offline", () => {
  drawGadgetSetup({
    element: <GadgetSetupCard kind="chart" onChange={vi.fn()} />,
  });
  fireEvent(window, new Event("offline"));
  try {
    expect(
      screen.queryByRole("button", { name: "Ask in your own words" }),
    ).toBeNull();
  } finally {
    fireEvent(window, new Event("online"));
  }
});

it("keeps the question when the language service returns no answer", async () => {
  const onChange = vi.fn();
  gadgetSetupMock.generate.mockResolvedValueOnce({ sql: "  " });
  drawGadgetSetup({
    element: <GadgetSetupCard kind="chart" onChange={onChange} />,
  });
  fireEvent.click(screen.getByText("Ask in your own words"));
  fireEvent.change(screen.getByRole("textbox", { name: "Your question" }), {
    target: { value: "Which counties?" },
  });
  fireEvent.click(screen.getByText("Ask"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(onChange).not.toHaveBeenCalled();
});

it("shows the author's original question above the way back", () => {
  drawGadgetSetup({
    element: (
      <ChartGadgetSettings
        settings={{
          ...initialChartSettings,
          query: { sql: "SELECT 1", question: "cases by age" },
        }}
        onChange={vi.fn()}
      />
    ),
  });
  expect(screen.getByText("Set by your question: 'cases by age'")).toBeTruthy();
});
