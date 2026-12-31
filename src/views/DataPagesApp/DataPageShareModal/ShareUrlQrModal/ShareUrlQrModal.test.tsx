import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { ShareUrlQrModal } from "@/views/DataPagesApp/DataPageShareModal/ShareUrlQrModal/ShareUrlQrModal";

vi.mock("qrcode", () => {
  return {
    default: {
      toDataURL: () => {
        return Promise.resolve("data:image/png;base64,AA==");
      },
    },
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ShareUrlQrModal", () => {
  it("downloads the QR code as a dashboard-qr PNG", async () => {
    const downloadedNames: string[] = [];
    vi.spyOn(Date, "now").mockReturnValue(123);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      function (this: HTMLAnchorElement) {
        downloadedNames.push(this.download);
      },
    );
    render(
      <ShareUrlQrModal
        url="https://example.com/d/page"
        isOpened
        onClose={vi.fn()}
      />,
    );
    const button = screen.getByRole("button", { name: "Download PNG" });

    await waitFor(() => {
      expect(button).toBeEnabled();
    });
    fireEvent.click(button);

    expect(downloadedNames).toEqual(["dashboard-qr-123.png"]);
  });
});
