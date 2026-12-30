import { modals, ModalsProvider } from "@mantine/modals";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openColumnSharingPrompt } from "@/components/privacy/privacy-helpers/openColumnSharingPrompt/openColumnSharingPrompt";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";

function _open(signal?: AbortSignal): ReturnType<typeof vi.fn> {
  const onAnswer = vi.fn();
  render(
    <ModalsProvider>
      <div />
    </ModalsProvider>,
  );
  act(() => {
    void openColumnSharingPrompt({
      datasetName: "Requests",
      lists: [{ columnName: "Estado", labels: ["Cerrada", "Recibida"] }],
      signal,
    }).then(onAnswer);
  });
  return onAnswer;
}

afterEach(() => {
  act(() => {
    modals.closeAll();
  });
});

describe("openColumnSharingPrompt", () => {
  it("resolves with the shared columns and closes", async () => {
    const onAnswer = _open();

    fireEvent.click(await screen.findByRole("button", { name: "Share" }));

    await waitFor(() => {
      expect(onAnswer).toHaveBeenCalledWith({
        kind: "shared",
        columnNames: ["Estado"],
      });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it("counts closing the prompt as a refusal", async () => {
    const onAnswer = _open();
    await screen.findByText("Cerrada, Recibida");

    act(() => {
      modals.closeAll();
    });

    await waitFor(() => {
      expect(onAnswer).toHaveBeenCalledWith({ kind: "refused" });
    });
  });

  it("closes without an answer when the run stops", async () => {
    const controller = new AbortController();
    const onAnswer = _open(controller.signal);
    await screen.findByText("Cerrada, Recibida");

    act(() => {
      controller.abort();
    });

    await waitFor(() => {
      expect(onAnswer).toHaveBeenCalledWith({ kind: "stopped" });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it("does not open for a run that already stopped", async () => {
    const onAnswer = _open(AbortSignal.abort());

    await waitFor(() => {
      expect(onAnswer).toHaveBeenCalledWith({ kind: "stopped" });
    });
    expect(screen.queryByText("Cerrada, Recibida")).not.toBeInTheDocument();
  });

  it("keeps the refusal when the run stops after Don't share", async () => {
    const controller = new AbortController();
    const onAnswer = _open(controller.signal);

    fireEvent.click(await screen.findByRole("button", { name: "Don't share" }));
    act(() => {
      controller.abort();
    });

    await waitFor(() => {
      expect(onAnswer).toHaveBeenCalledWith({ kind: "refused" });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });
});
