import { describe, expect, it } from "vitest";
import { RefreshFailure } from "../RefreshFailure/RefreshFailure";
import { UpstreamDownload } from "./UpstreamDownload";
import type { FetchImplementation } from "./UpstreamDownload";

const COMMIT_SHA = "ab".repeat(20);
const COMMITS_BODY = JSON.stringify([{ sha: COMMIT_SHA }]);
const COMMITS_URL =
  "https://api.github.com/repos/disposable-email-domains/disposable-email-domains/commits?path=disposable_email_blocklist.conf&per_page=1";
const RAW_LIST_URL = `https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/${COMMIT_SHA}/disposable_email_blocklist.conf`;
const LIST_TEXT = "a.example\nb.example\n";

type RecordedRequest = Readonly<{ url: string; init: RequestInit }>;

/**
 * A fetch stub that answers the commit lookup with `commitsResponse`, answers
 * list downloads with `listText`, and records every request it receives.
 */
function _makeFetchStub(
  options: Readonly<{ commitsResponse: () => Response; listText: string }>,
): Readonly<{
  fetchImplementation: FetchImplementation;
  requests: RecordedRequest[];
}> {
  const requests: RecordedRequest[] = [];
  const fetchImplementation: FetchImplementation = async (url, init) => {
    requests.push({ url, init });
    if (url.startsWith("https://api.github.com/")) {
      return options.commitsResponse();
    }
    return new Response(options.listText, { status: 200 });
  };
  return { fetchImplementation, requests };
}

/** What a download that must stop reports, or a failure when it completes. */
async function _captureFailure(
  download: Promise<unknown>,
): Promise<Readonly<{ message: string; fix: string }>> {
  try {
    await download;
  } catch (error) {
    if (RefreshFailure.isFailure(error)) {
      return { message: error.message, fix: error.fix };
    }
    throw error;
  }
  throw new Error("Expected the download to stop, but it completed.");
}

describe("UpstreamDownload.downloadFileContents", () => {
  it("downloads the list at the commit SHA it looked up", async () => {
    const stub = _makeFetchStub({
      commitsResponse: () => {
        return new Response(COMMITS_BODY);
      },
      listText: LIST_TEXT,
    });

    await UpstreamDownload.downloadFileContents({
      fetchImplementation: stub.fetchImplementation,
    });

    expect(
      stub.requests.map((request) => {
        return request.url;
      }),
    ).toEqual([COMMITS_URL, RAW_LIST_URL]);
  });

  it("asks GitHub for JSON when it looks up the commit", async () => {
    const stub = _makeFetchStub({
      commitsResponse: () => {
        return new Response(COMMITS_BODY);
      },
      listText: LIST_TEXT,
    });

    await UpstreamDownload.downloadFileContents({
      fetchImplementation: stub.fetchImplementation,
    });

    expect(stub.requests[0]?.init.headers).toEqual(
      expect.objectContaining({ Accept: "application/vnd.github+json" }),
    );
  });

  it("gives every GitHub request a timeout signal", async () => {
    const stub = _makeFetchStub({
      commitsResponse: () => {
        return new Response(COMMITS_BODY);
      },
      listText: LIST_TEXT,
    });

    await UpstreamDownload.downloadFileContents({
      fetchImplementation: stub.fetchImplementation,
    });

    expect(
      stub.requests.map((request) => {
        return request.init.signal instanceof AbortSignal;
      }),
    ).toEqual([true, true]);
  });

  it("names the commit in the header of the upstream file", async () => {
    const stub = _makeFetchStub({
      commitsResponse: () => {
        return new Response(COMMITS_BODY);
      },
      listText: LIST_TEXT,
    });

    const fileContents = await UpstreamDownload.downloadFileContents({
      fetchImplementation: stub.fetchImplementation,
    });

    expect(fileContents).toContain(`# Upstream commit: ${COMMIT_SHA}`);
  });

  it("stops the refresh when the commit list has an unexpected shape", async () => {
    const stub = _makeFetchStub({
      commitsResponse: () => {
        return new Response('{"message":"Not a list"}');
      },
      listText: LIST_TEXT,
    });

    const failure = await _captureFailure(
      UpstreamDownload.downloadFileContents({
        fetchImplementation: stub.fetchImplementation,
      }),
    );

    expect(failure.message).toContain("unexpected shape");
  });

  it("stops the refresh when GitHub lists no commits", async () => {
    const stub = _makeFetchStub({
      commitsResponse: () => {
        return new Response("[]");
      },
      listText: LIST_TEXT,
    });

    const failure = await _captureFailure(
      UpstreamDownload.downloadFileContents({
        fetchImplementation: stub.fetchImplementation,
      }),
    );

    expect(failure.message).toContain("lists no commits");
  });

  it("stops the refresh when the commit lookup gets an error status", async () => {
    const stub = _makeFetchStub({
      commitsResponse: () => {
        return new Response("{}", { status: 503 });
      },
      listText: LIST_TEXT,
    });

    const failure = await _captureFailure(
      UpstreamDownload.downloadFileContents({
        fetchImplementation: stub.fetchImplementation,
      }),
    );

    expect(failure.message).toContain("HTTP 503");
  });

  it("removes control characters from an invalid downloaded line in the stop", async () => {
    const stub = _makeFetchStub({
      commitsResponse: () => {
        return new Response(COMMITS_BODY);
      },
      listText: "a.example\n\u001b[31mbad\n",
    });

    const failure = await _captureFailure(
      UpstreamDownload.downloadFileContents({
        fetchImplementation: stub.fetchImplementation,
      }),
    );

    expect(failure.message).not.toContain("\u001b");
    expect(failure.message).toContain("[31mbad");
  });
});
