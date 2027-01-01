import { test } from "./data-page-list.fixtures";
import type { Page, Request } from "@playwright/test";

function _describeRequest({
  request,
  secondEdit,
}: Readonly<{
  request: Request;
  secondEdit: string;
}>): string | undefined {
  const path = new URL(request.url()).pathname;
  if (path.endsWith("/rpc/rpc_data_pages__save_draft")) {
    const payload = request.postDataJSON() as {
      p_expected_revision: number;
      p_document: unknown;
    };
    const includesSecondEdit = JSON.stringify(payload.p_document).includes(
      secondEdit,
    );
    return `save at revision ${payload.p_expected_revision}, second edit: ${includesSecondEdit}`;
  }
  if (path.endsWith("/data_pages__drafts") && request.method() === "GET") {
    return "draft read";
  }
  return undefined;
}

async function _watchConflictNotice(editor: Page): Promise<void> {
  await editor.evaluate(() => {
    const observer = new MutationObserver(() => {
      if (
        document.body.innerText.includes(
          "This page was changed in another tab or on another device.",
        )
      ) {
        document.documentElement.setAttribute(
          "data-list-test-conflict",
          "true",
        );
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });
}

/** Records transient conflicts and adds draft transport details on failure. */
export async function recordDraftRecovery({
  editor,
  secondEdit,
}: Readonly<{ editor: Page; secondEdit: string }>): Promise<
  () => Promise<void>
> {
  const trace: string[] = [];
  editor.on("response", (response) => {
    const detail = _describeRequest({
      request: response.request(),
      secondEdit,
    });
    if (detail) {
      trace.push(`${detail}: HTTP ${response.status()}`);
    }
  });
  editor.on("requestfailed", (request) => {
    const detail = _describeRequest({ request, secondEdit });
    if (detail) {
      trace.push(`${detail}: ${request.failure()?.errorText ?? "failed"}`);
    }
  });
  await _watchConflictNotice(editor);
  return () => {
    return test.info().attach("Draft recovery requests", {
      body: trace.join("\n"),
      contentType: "text/plain",
    });
  };
}
