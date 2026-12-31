import { Modal } from "@mantine/core";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { ShareConfirmModal } from "./ShareConfirmModal";
import type { ReactNode } from "react";

/** The confirmation open inside another modal, as in the share modal. */
function Harness({
  onConfirm,
  onOuterClose,
}: Readonly<{
  onConfirm: () => void;
  onOuterClose: () => void;
}>): ReactNode {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <Modal opened onClose={onOuterClose} title="Share">
      <ShareConfirmModal
        isOpen={isOpen}
        title="Make private?"
        body="1 person will lose access."
        confirmLabel="Make private"
        onConfirm={() => {
          onConfirm();
          setIsOpen(false);
        }}
        onCancel={() => {
          setIsOpen(false);
        }}
      />
    </Modal>
  );
}

function renderHarness(): { onConfirm: () => void; onOuterClose: () => void } {
  const onConfirm = vi.fn();
  const onOuterClose = vi.fn();
  render(<Harness onConfirm={onConfirm} onOuterClose={onOuterClose} />);
  return { onConfirm, onOuterClose };
}

describe("ShareConfirmModal", () => {
  it("closes only itself on the first Escape", async () => {
    const { onConfirm, onOuterClose } = renderHarness();
    await screen.findByText("1 person will lose access.");

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() => {
      expect(screen.queryByText("1 person will lose access.")).toBeNull();
    });
    expect(onOuterClose).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("lets a second Escape close the modal around it", async () => {
    const { onOuterClose } = renderHarness();
    await screen.findByText("1 person will lose access.");

    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "Escape" });

    expect(onOuterClose).toHaveBeenCalledTimes(1);
  });

  it("moves focus to the modal around it once confirmed", async () => {
    const { onConfirm } = renderHarness();

    fireEvent.click(
      await screen.findByRole("button", { name: "Make private" }),
    );

    await waitFor(() => {
      expect(screen.queryByText("1 person will lose access.")).toBeNull();
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "Share" })).toHaveFocus();
  });
});
