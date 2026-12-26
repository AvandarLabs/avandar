"""Single-source help text for review_store.py root, groups, and subcommands."""

from __future__ import annotations

from review_store_lib.cli_theme import PROGRAM_NAME, Theme


def build_help_text(topic: tuple[str, ...], theme: Theme) -> str:
    """Build formatted help output for root () or any command path tuple."""
    builders = {
        (): _root_help,
        ("resolve-dir",): _resolve_dir_help,
        ("validate",): _validate_help,
        ("threads",): _threads_group_help,
        ("threads", "list"): _threads_list_help,
        ("threads", "create"): _threads_create_help,
        ("threads", "reply"): _threads_reply_help,
        ("threads", "set-state"): _threads_set_state_help,
        ("viewed",): _viewed_group_help,
        ("viewed", "list"): _viewed_list_help,
        ("viewed", "set"): _viewed_set_help,
        ("viewed", "refresh"): _viewed_refresh_help,
        ("guide",): _guide_group_help,
        ("guide", "check-coverage"): _guide_coverage_help,
        ("cleanup",): _cleanup_help,
    }
    builder = builders.get(topic, _root_help)
    return builder(theme)


def _root_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent(PROGRAM_NAME)}: Read, validate, and mutate canonical Ava Review Protocol artifacts.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [-h | --help] [--repo <path>] [--dir <path>] [--comparison <scope>] <command> [args...]",
        "",
        f"{theme.heading('Global Options:')}",
        "  -h, --help                Show help on stdout and exit 0.",
        "  --repo <path>             Repository path for Git discovery (default: current directory).",
        "  --dir <path>              Explicit review directory override (skips XDG resolution).",
        "  --comparison <scope>      Diff scope: '.', 'working', 'staged', or <base-ref> (default: repo base branch).",
        "",
        f"{theme.heading('Commands:')}",
        "  resolve-dir               Print canonical XDG review directory and keys.",
        "  validate                  Validate a threads, viewed, or guide JSON file.",
        "  threads <action>          List, create, reply to, or update state of local threads.",
        "  viewed <action>           List, set, or refresh file viewed/dismissed states.",
        "  guide <action>            Verify guide.json schema and diff file coverage.",
        "  cleanup                   List or prune stale branch directories under XDG state.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} resolve-dir --raw",
        f"  python3 {PROGRAM_NAME} --comparison develop threads list --open-human",
    ])


def _resolve_dir_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('resolve-dir')}: Resolve canonical XDG review directory and addressing keys.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [--repo <path>] [--comparison <scope>] resolve-dir [--raw]",
        "",
        f"{theme.heading('Options:')}",
        "  --raw                     Print only the absolute reviewDir path on stdout.",
        "  -h, --help                Show this help and exit 0.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} resolve-dir",
        f"  python3 {PROGRAM_NAME} --comparison . resolve-dir --raw",
    ])


def _validate_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('validate')}: Validate a protocol JSON file against v1 schema invariants.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} validate <threads|viewed|guide> <file>",
        "",
        f"{theme.heading('Arguments:')}",
        "  <threads|viewed|guide>    Schema kind to validate against.",
        "  <file>                    Path to the JSON file to check.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} validate threads /path/to/threads.json",
        f"  python3 {PROGRAM_NAME} validate guide /path/to/guide.json",
    ])


def _threads_group_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('threads')}: Inspect and mutate canonical local review threads.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] threads <list|create|reply|set-state> [args...]",
        "",
        f"{theme.heading('Subcommands:')}",
        "  list                      List threads with optional filters.",
        "  create                    Append one or more new threads from JSON input.",
        "  reply                     Append a reply message to an existing thread.",
        "  set-state                 Mark a thread 'open' or 'resolved'.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} threads list --open-human",
        f"  python3 {PROGRAM_NAME} threads reply thr-1 --author claude --role agent --body 'Done.'",
    ])


def _threads_list_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('threads list')}: Print local threads as JSON, optionally filtered.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] threads list [--open-human] [--file <path>] [--category <comment|finding|explainer>]",
        "",
        f"{theme.heading('Options:')}",
        "  --open-human              Return only open threads whose latest message has authorRole 'human'.",
        "  --file <path>             Filter by exact anchor.file repo-relative path.",
        "  --category <kind>         Filter by 'comment', 'finding', or 'explainer'.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} threads list",
        f"  python3 {PROGRAM_NAME} threads list --open-human --file src/app.ts",
    ])


def _threads_create_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('threads create')}: Validate and append new local threads under threads.lock.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] threads create [--input <file>]",
        "",
        f"{theme.heading('Options:')}",
        "  --input <file>            Read JSON object or array from <file> (default: stdin).",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} threads create --input findings.json",
        f"  cat finding.json | python3 {PROGRAM_NAME} threads create",
    ])


def _threads_reply_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('threads reply')}: Append a reply message to an existing local thread.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] threads reply <thread-id> --author <name> --role <human|agent> (--body <text> | --stdin) [--message-id <id>]",
        "",
        f"{theme.heading('Options:')}",
        "  --author <name>           Display handle or agent name (required).",
        "  --role <human|agent>      Message authorRole (required).",
        "  --body <text>             Reply markdown text (mutually exclusive with --stdin).",
        "  --stdin                   Read reply markdown text from stdin.",
        "  --message-id <id>         Explicit message ID (default: generated msg-<12-hex>).",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} threads reply thr-1 --author claude --role agent --body 'Done.'",
        f"  printf 'Explained here.' | python3 {PROGRAM_NAME} threads reply thr-1 --author claude --role agent --stdin",
    ])


def _threads_set_state_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('threads set-state')}: Set a local thread's state to open or resolved.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] threads set-state <thread-id> <open|resolved>",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} threads set-state thr-1 resolved",
        f"  python3 {PROGRAM_NAME} threads set-state thr-1 open",
    ])


def _viewed_group_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('viewed')}: Inspect and update canonical viewed/dismissed file states.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] viewed <list|set|refresh> [args...]",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} viewed list",
        f"  python3 {PROGRAM_NAME} viewed set src/app.ts VIEWED",
    ])


def _viewed_list_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('viewed list')}: Print viewed.json as JSON.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] viewed list",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} viewed list",
        f"  python3 {PROGRAM_NAME} --comparison . viewed list",
    ])


def _viewed_set_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('viewed set')}: Set one file's viewed state under viewed.lock.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] viewed set <path> <VIEWED|UNVIEWED|DISMISSED> [--source <local|github>] [--content-hash <hash>]",
        "",
        f"{theme.heading('Options:')}",
        "  --source <local|github>   Origin of state update (default: local).",
        "  --content-hash <hash>     Override computed disk sha256 hash.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} viewed set src/app.ts VIEWED",
        f"  python3 {PROGRAM_NAME} viewed set src/app.ts UNVIEWED --source local",
    ])


def _viewed_refresh_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('viewed refresh')}: Re-hash VIEWED files on disk and demote edited files to DISMISSED.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] viewed refresh",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} viewed refresh",
        f"  python3 {PROGRAM_NAME} --repo /path/to/repo viewed refresh",
    ])


def _guide_group_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('guide')}: Validate structured diff guides.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [global options] guide check-coverage <guide-json>",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} guide check-coverage /path/to/guide.json",
        f"  python3 {PROGRAM_NAME} --comparison . guide check-coverage /path/to/guide.json",
    ])


def _guide_coverage_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('guide check-coverage')}: Validate guide.json and verify exact file parity with git diff.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [--repo <path>] [--comparison <scope>] guide check-coverage <guide-json>",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} guide check-coverage /path/to/guide.json",
        f"  python3 {PROGRAM_NAME} --comparison develop guide check-coverage /path/to/guide.json",
    ])


def _cleanup_help(theme: Theme) -> str:
    return "\n".join([
        f"{theme.accent('cleanup')}: List or remove stale branch review directories under XDG state.",
        "",
        f"{theme.heading('Usage:')}",
        f"  python3 {PROGRAM_NAME} [--repo <path>] cleanup [--apply] [--include-detached]",
        "",
        f"{theme.heading('Options:')}",
        "  --apply                   Delete stale directories (default: dry-run only).",
        "  --include-detached        Also treat detached-* branch directories as stale.",
        "",
        f"{theme.heading('Examples:')}",
        f"  python3 {PROGRAM_NAME} cleanup",
        f"  python3 {PROGRAM_NAME} cleanup --apply",
    ])
