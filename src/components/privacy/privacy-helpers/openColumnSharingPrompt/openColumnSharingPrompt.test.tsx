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
  it("focuses the introduction when the prompt opens", async () => {
    const onAnswer = _open();
    const introduction = await screen.findByText(/^To answer your question/);

    await waitFor(() => {
      expect(introduction).toHaveFocus();
    });
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it.each(["Requests", "Beds"])(
    "starts with only the offered columns selected when the next prompt is for %s",
    async (datasetName) => {
      const firstAnswer = vi.fn();
      const secondAnswer = vi.fn();
      render(
        <ModalsProvider
          modalProps={{
            // Keep the closing body mounted without depending on timer speed.
            keepMounted: true,
            transitionProps: { duration: 0 },
          }}
        >
          <div />
        </ModalsProvider>,
      );
      act(() => {
        void openColumnSharingPrompt({
          datasetName: "Requests",
          lists: [{ columnName: "Estado", labels: ["Cerrada", "Recibida"] }],
          signal: undefined,
        }).then(firstAnswer);
      });

      fireEvent.click(await screen.findByRole("button", { name: "Share" }));
      act(() => {
        void openColumnSharingPrompt({
          datasetName,
          lists: [{ columnName: "Tipo", labels: ["Consulta", "Queja"] }],
          signal: undefined,
        }).then(secondAnswer);
      });

      const choice = screen.getByRole("checkbox", { name: "Tipo" });
      expect(choice).toBeChecked();
      fireEvent.click(choice);
      expect(screen.getByRole("button", { name: "Share" })).toBeDisabled();
      fireEvent.click(choice);
      fireEvent.click(screen.getByRole("button", { name: "Share" }));

      await waitFor(() => {
        expect(firstAnswer).toHaveBeenCalledExactlyOnceWith({
          kind: "shared",
          columnNames: ["Estado"],
        });
        expect(secondAnswer).toHaveBeenCalledExactlyOnceWith({
          kind: "shared",
          columnNames: ["Tipo"],
        });
      });
    },
  );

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
