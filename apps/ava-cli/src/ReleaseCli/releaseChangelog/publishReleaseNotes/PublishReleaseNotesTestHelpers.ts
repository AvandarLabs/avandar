import type {
  CommandResult,
  ReleaseCommands,
} from "@ava-cli/ReleaseCli/createReleaseCommands";

const GITHUB_CREDITS_RESPONSE: CommandResult = {
  ok: true,
  stdout: JSON.stringify({
    data: {
      repository: {
        object: {
          authors: {
            nodes: [
              {
                name: "Human",
                user: { login: "jpsyx", __typename: "User" },
              },
            ],
            pageInfo: { hasNextPage: false },
          },
          associatedPullRequests: {
            nodes: [],
            pageInfo: { hasNextPage: false },
          },
        },
      },
    },
  }),
  stderr: "",
};

type FakeGitOptions = Readonly<{
  tags?: string;
  ghReleaseView?: CommandResult;
  ghReleaseCreate?: CommandResult;
  log?: string;
  stat?: string;
  diff?: string;
  remoteUrl?: string;
  localTagExistsResult?: CommandResult;
  remoteLsRemoteOutput?: string;
}>;

type ResolvedFakeGitConfig = Readonly<{
  tags: string;
  log: string;
  stat: string;
  diff: string;
  remoteUrl: string;
  remoteLsRemoteOutput: string;
}>;

function _createFakeReadGit(
  config: ResolvedFakeGitConfig,
): ReleaseCommands["readGit"] {
  return (args) => {
    const joined = args.join(" ");
    if (joined === "tag --list v* --sort=v:refname") {
      return config.tags;
    }
    if (joined.startsWith("log ")) {
      return config.log;
    }
    if (joined.startsWith("show --stat --format= ")) {
      return config.stat;
    }
    if (joined.startsWith("show --format= ")) {
      return config.diff;
    }
    if (joined === "remote get-url origin") {
      return config.remoteUrl;
    }
    if (joined.startsWith("ls-remote --tags origin")) {
      return config.remoteLsRemoteOutput;
    }
    return undefined;
  };
}

const DEFAULT_FAKE_GIT_CONFIG: ResolvedFakeGitConfig = {
  tags: "v0.12.0\nv0.13.0",
  log: "sha1full\x1fA real change",
  stat: "1 file changed",
  diff: "diff --git a/foo b/foo",
  remoteUrl: "git@github.com:AvandarLabs/avandar.git",
  remoteLsRemoteOutput: "sha1full\trefs/tags/v0.13.0",
};

const DEFAULT_GH_RELEASE_VIEW: CommandResult = {
  ok: false,
  stdout: "",
  stderr: "release not found",
};

const DEFAULT_GH_RELEASE_CREATE: CommandResult = {
  ok: true,
  stdout: "https://github.com/org/repo/releases/tag/v0.13.0",
  stderr: "",
};

const DEFAULT_LOCAL_TAG_EXISTS: CommandResult = {
  ok: true,
  stdout: "sha1full",
  stderr: "",
};

/** Creates a fake Git runner for release-note publishing tests. */
export function createFakeGit(options: FakeGitOptions = {}): ReleaseCommands {
  const ghReleaseView = options.ghReleaseView ?? DEFAULT_GH_RELEASE_VIEW;
  const ghReleaseCreate = options.ghReleaseCreate ?? DEFAULT_GH_RELEASE_CREATE;
  const localTagExistsResult =
    options.localTagExistsResult ?? DEFAULT_LOCAL_TAG_EXISTS;

  return {
    repoRoot: "/fake/repo",
    dryRun: false,
    readGit: _createFakeReadGit({
      tags: options.tags ?? DEFAULT_FAKE_GIT_CONFIG.tags,
      log: options.log ?? DEFAULT_FAKE_GIT_CONFIG.log,
      stat: options.stat ?? DEFAULT_FAKE_GIT_CONFIG.stat,
      diff: options.diff ?? DEFAULT_FAKE_GIT_CONFIG.diff,
      remoteUrl: options.remoteUrl ?? DEFAULT_FAKE_GIT_CONFIG.remoteUrl,
      remoteLsRemoteOutput:
        options.remoteLsRemoteOutput ??
        DEFAULT_FAKE_GIT_CONFIG.remoteLsRemoteOutput,
    }),
    tryGit: (args) => {
      if (args.join(" ").startsWith("rev-parse --verify --quiet refs/tags/")) {
        return localTagExistsResult;
      }
      return { ok: true, stdout: "", stderr: "" };
    },
    readCommand: (command, args) => {
      if (command === "gh" && args[0] === "release" && args[1] === "view") {
        return ghReleaseView;
      }
      return GITHUB_CREDITS_RESPONSE;
    },
    mutate: (command, args) => {
      if (command === "gh" && args[0] === "release" && args[1] === "create") {
        return ghReleaseCreate;
      }
      return { ok: true, stdout: "", stderr: "" };
    },
    mutateQuietly: () => {
      return { ok: true, stdout: "", stderr: "" };
    },
  };
}
