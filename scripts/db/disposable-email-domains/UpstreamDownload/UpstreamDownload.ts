import { z } from "zod";
import { CliTheme } from "../../../../apps/ava-cli/src/utils/CliTheme/CliTheme";
import { DisposableEmailDomains } from "../DisposableEmailDomains/DisposableEmailDomains";
import { RefreshFailure } from "../RefreshFailure/RefreshFailure";

const UPSTREAM_REPOSITORY = "disposable-email-domains/disposable-email-domains";
const UPSTREAM_LIST_PATH = "disposable_email_blocklist.conf";
const UPSTREAM_COMMITS_URL = `https://api.github.com/repos/${UPSTREAM_REPOSITORY}/commits?path=${UPSTREAM_LIST_PATH}&per_page=1`;
const GITHUB_USER_AGENT = "disposable-email-domains-refresh";

/** The media type GitHub's REST API answers with JSON. */
const GITHUB_API_ACCEPT_HEADER = "application/vnd.github+json";

/** How long one GitHub request may take, including reading its body. */
const GITHUB_REQUEST_TIMEOUT_MILLISECONDS = 30_000;

/** How long a slow download runs before its still-working line repeats. */
const STILL_WORKING_INTERVAL_MILLISECONDS = 10_000;

/**
 * The part of GitHub's commit list this command reads: the full SHA of each
 * commit. Anything that does not match is treated as an unexpected response.
 */
const COMMIT_LIST_SCHEMA = z.array(
  z.object({ sha: z.string().regex(/^[0-9a-f]{40}$/) }),
);

/** The fetch a download uses. The refresh command passes the global one. */
export type FetchImplementation = (
  url: string,
  init: RequestInit,
) => Promise<Response>;

/** Sends a GitHub request, turning a network failure into a stop. */
async function _requestGitHub(
  options: Readonly<{
    url: string;
    accept: string | undefined;
    fetchImplementation: FetchImplementation;
  }>,
): Promise<Response> {
  try {
    return await options.fetchImplementation(options.url, {
      headers: {
        "User-Agent": GITHUB_USER_AGENT,
        ...(options.accept === undefined ? {} : { Accept: options.accept }),
      },
      signal: AbortSignal.timeout(GITHUB_REQUEST_TIMEOUT_MILLISECONDS),
    });
  } catch (error) {
    throw RefreshFailure.fromMessage({
      problem: `Could not reach GitHub: ${RefreshFailure.getMessageFromError(error)}`,
      fix: "Nothing was written. Check the network connection, then run the command again.",
    });
  }
}

/** The body of a GitHub response, or a stop when GitHub refused the request. */
async function _fetchGitHubText(
  options: Readonly<{
    url: string;
    accept: string | undefined;
    fetchImplementation: FetchImplementation;
  }>,
): Promise<string> {
  const response = await _requestGitHub(options);
  if (!response.ok) {
    throw RefreshFailure.fromMessage({
      problem: `GitHub responded with HTTP ${response.status} for ${options.url}.`,
      fix: "Nothing was written. Wait a few minutes, then run the command again.",
    });
  }
  return await response.text();
}

function _parseJsonOrUndefined(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The full SHA of the newest upstream commit that changed the list. */
async function _fetchLatestUpstreamCommitSha(
  options: Readonly<{ fetchImplementation: FetchImplementation }>,
): Promise<string> {
  const commitListText = await _fetchGitHubText({
    url: UPSTREAM_COMMITS_URL,
    accept: GITHUB_API_ACCEPT_HEADER,
    fetchImplementation: options.fetchImplementation,
  });
  const parsedCommits = COMMIT_LIST_SCHEMA.safeParse(
    _parseJsonOrUndefined(commitListText),
  );
  if (!parsedCommits.success) {
    throw RefreshFailure.fromMessage({
      problem: "GitHub returned a commit list in an unexpected shape.",
      fix: "Nothing was written. Run the command again later. If it keeps failing, check the upstream repository.",
    });
  }
  const [latestCommit] = parsedCommits.data;
  if (latestCommit === undefined) {
    throw RefreshFailure.fromMessage({
      problem: `GitHub lists no commits for ${UPSTREAM_LIST_PATH}.`,
      fix: "Nothing was written. Check the upstream repository, then run the command again.",
    });
  }
  return latestCommit.sha;
}

/** Prints a still-working line on stderr while `work` runs. */
async function _withStillWorkingLine<Result>(
  options: Readonly<{ label: string; work: Promise<Result> }>,
): Promise<Result> {
  const stillWorkingTimer = setInterval(() => {
    CliTheme.progress(`Still working on ${options.label}.`);
  }, STILL_WORKING_INTERVAL_MILLISECONDS);
  try {
    return await options.work;
  } finally {
    clearInterval(stillWorkingTimer);
  }
}

/** Parses the downloaded list, or stops the refresh when a line is invalid. */
function _parseDownloadedDomains(listText: string): string[] {
  try {
    return DisposableEmailDomains.parseDomainList(listText);
  } catch (error) {
    throw RefreshFailure.fromMessage({
      problem: `The upstream list is not valid. ${RefreshFailure.getMessageFromError(error)}`,
      fix: "Nothing was written. Check the upstream repository, then run the command again.",
    });
  }
}

/** The upstream file content: a provenance header, then the domains. */
function _makeUpstreamFileContents(
  options: Readonly<{ commitSha: string; domains: readonly string[] }>,
): string {
  const header = [
    "# Generated by `pnpm db:refresh-disposable-domains`. Do not edit by hand.",
    "# Source: https://github.com/disposable-email-domains/disposable-email-domains",
    `# Upstream commit: ${options.commitSha}`,
    "# License: CC0-1.0",
  ].join("\n");
  return `${header}\n${options.domains.join("\n")}\n`;
}

/** Downloads the list at the newest commit that changed it, pinned by SHA. */
async function _downloadFileContents(
  options: Readonly<{ fetchImplementation: FetchImplementation }> = {
    fetchImplementation: fetch,
  },
): Promise<string> {
  CliTheme.progress("Looking up the latest upstream commit.");
  const commitSha = await _withStillWorkingLine({
    label: "looking up the latest upstream commit",
    work: _fetchLatestUpstreamCommitSha(options),
  });
  CliTheme.progress(
    `Downloading the upstream list at commit ${commitSha.slice(0, 7)}.`,
  );
  const listText = await _withStillWorkingLine({
    label: "downloading the upstream list",
    work: _fetchGitHubText({
      url: `https://raw.githubusercontent.com/${UPSTREAM_REPOSITORY}/${commitSha}/${UPSTREAM_LIST_PATH}`,
      accept: undefined,
      fetchImplementation: options.fetchImplementation,
    }),
  });
  const domains = _parseDownloadedDomains(listText);
  CliTheme.info(`Downloaded ${domains.length} upstream domains.`);
  return _makeUpstreamFileContents({ commitSha, domains });
}

/**
 * Downloads the upstream disposable domain list, pinned to the commit that last
 * changed it, and returns the file content to write. Its only caller is
 * `_refreshDomainList` in the refresh command. Nothing is written here.
 */
export const UpstreamDownload = {
  /** The upstream list as its file should hold it, ready to write. */
  downloadFileContents: _downloadFileContents,
};
