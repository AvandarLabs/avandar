# Three skills for local code review

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>117</td><td>Insertions (+)</td><td>15,823</td></tr>
> <tr><td>Added</td><td>113</td><td>Deletions (-)</td><td>0</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+15,823</td></tr>
> </table>

</small>

## 1. Purpose

A reviewer who wanted to record local findings<sup>G4</sup> used the same viewer-oriented workflow as the author preparing review materials and the engineer answering comments. The critique mode prepared review material after recording the findings. The three roles now have separate entry points and share local review files.

This change:

- Gives authors, reviewers, and engineers separate skills that share review files for the same Git comparison<sup>G2</sup> (§4).
- Gives authors a guide covering every changed file, a read-only progress report, and a reviewed walkthrough<sup>G10</sup> with a compact PDF (§5).
- Records findings<sup>G4</sup> locally and lets engineers answer the latest human message on open threads<sup>G8</sup> (§6).
- Checks in pull request CI that each skill runs on its own and carries the same review helper and writing rules (§7).

## 2. Background technical context

The review protocol<sup>G6</sup> predates these three skills and defines the files they share.

```text
agent-skills/
├── public-skills/
│   ├── review-protocol/
│   │   ├── SPEC.md
│   │   └── tools/
│   └── skills/
│       ├── diff-review/
│       ├── review-critique/       (new)
│       ├── review-prep/           (new)
│       └── review-respond/        (new)
└── tests/
    └── review-skills/             (new)
```

<small>

| Unit | What it is |
| --- | --- |
| `SPEC.md` | Defines where review tools store comments, viewed progress, and guides. |
| `review-protocol/tools/` | Contains the Python helper each skill copies to find, read, and write review files. |
| `diff-review/` | Prepares diffs, records findings<sup>G4</sup>, and answers comments through the existing viewer-oriented workflow. |
| `review-critique/` | Lets reviewers examine a Git diff or pull request and record local findings<sup>G4</sup>. |
| `review-prep/` | Groups changed files for review and explains how the changed code works. |
| `review-respond/` | Lets engineers answer human comments and apply requested fixes. |
| `tests/review-skills/` | Checks standalone installs. Its sync script updates the bundled copies. |

</small>

## 3. Shape of the solution

The three skills exchange local files for one Git comparison<sup>G2</sup>. The author saves review material, the reviewer can record findings<sup>G4</sup> before any guide exists, and the engineer can answer open threads<sup>G8</sup> ending in a human message. Each skill runs its own Python review store<sup>G7</sup>.

```mermaid
%%{init: {'themeVariables': {'fontSize': '12px'}, 'flowchart': {'wrappingWidth': 230, 'nodeSpacing': 160, 'rankSpacing': 78}}}%%
flowchart TD
  Author["Author skill<br/>prepares review material"]
  Store["Local directory for one<br/>branch and comparison"]
  Reviewer["Reviewer skill<br/>checks the diff"]
  Engineer["Engineer skill answers<br/>human comments"]
  Author -->|"Saves guides<br/>and walkthrough"| Store
  Reviewer -->|"Records findings with severity"| Store
  Store -->|"Provides threads ending<br/>in a human message"| Engineer
  Engineer -->|"Appends replies<br/>and updates viewed files"| Store
```

> *Each copy of the helper locates the same files for the same repository, branch, and comparison<sup>G2</sup>.*

## 4. Each skill finds local review files from the repository, branch, and Git comparison

The Python review store<sup>G7</sup> locates review files using a Git checkout and a comparison<sup>G2</sup>. After it selects a comparison, each skill passes that choice to later commands. A base ref<sup>G1</sup> such as `develop` selects the diff from the merge base to `HEAD`. The comparison `.` selects tracked changes against `HEAD` plus nonignored untracked files. The comparison `working` selects unstaged changes plus nonignored untracked files. The comparison `staged` selects only staged changes.

```text
$XDG_STATE_HOME/ava-review/<repo-key>/<branch-key>/<scope-key>/
```

An unset or relative `XDG_STATE_HOME` falls back to `~/.local/state`. When the helper can parse an owner and repository name from `origin`, it uses those names for the repository key. Otherwise it derives the key from Git's common directory, so linked worktrees of the same local repository share that portion of the path. Short hashes of the branch name and base ref<sup>G1</sup> help distinguish names that become the same readable slug. The protocol defines these rules in `agent-skills/public-skills/review-protocol/SPEC.md`.

The existing `diff-review` launcher in `package.json` uses its own artifacts. The new skills share versioned discussion and viewed records<sup>G9</sup> through the review protocol<sup>G6</sup>.

## 5. Authors save the files reviewers use to navigate and understand the diff

Once the author skill knows where the review files live, it saves the guide and walkthrough<sup>G10</sup> locally. The guide groups changed files in reading order. The walkthrough explains the design and behavior of the changed code. Authors can also regenerate the guide, mark files viewed or unviewed, and explicitly prune review directories<sup>G5</sup> for deleted branches.

### 5.1 A failed Markdown replacement triggers restoration of the preceding guide JSON

Tools read `guide.json`. Reviewers can read `guide.md`, which the writer generates from the same list of file groups.

#### The Problem

If the JSON and Markdown are saved separately, the second write can fail after the first succeeds. A machine reading the JSON and a person reading the Markdown would then see different guides for the same comparison<sup>G2</sup>.

#### The Solution

Before acquiring the directory lock, `save-artifact.py` stamps the candidate JSON with its generation time. The review store<sup>G7</sup> rejects duplicate paths during schema validation and then compares the guide's path set with the Git comparison<sup>G2</sup>.

| File paths in the proposed guide | File paths in the Git comparison |
| --- | --- |
| The author assigns `src/report.ts` to one group in the candidate JSON. | Git lists `src/report.ts` as the only file in the selected comparison<sup>G2</sup>. |

A guide missing that file, listing it twice, or adding another path fails before published files change. Once the candidate passes, the writer stages both replacement files and saves a copy of any existing guide JSON.

**File: `agent-skills/public-skills/skills/review-prep/scripts/save-artifact.py`**

```python {6-14}
def write_guide_pair(outputs: Sequence[tuple[Path, bytes]]) -> None:
    ...
    try:
        with ExitStack() as staging:
            ...
            os.replace(staged_json, guide_json)
            try:
                os.replace(staged_markdown, guide_markdown)
            except OSError:
                if saved_json is None:
                    guide_json.unlink()
                else:
                    os.replace(saved_json, guide_json)
                raise
    ...
```

Suppose the saved guide predates a change to `src/report.ts`. The replacement guide includes that path. If the Markdown replacement raises an error after the JSON replacement succeeds, the writer restores the previous JSON and reports the failed save. On a first save it removes the new JSON. A successful retry leaves both files on the replacement guide.

The lock serializes guide writers. A reader that opens the files between the two replacements can see different revisions of the guide. The rollback handles an `OSError` raised by the Markdown replacement. A process interruption between replacements or an I/O error during rollback can still leave the pair out of sync.

```mermaid
%%{init: {'themeVariables': {'fontSize': '14px'}, 'flowchart': {'wrappingWidth': 235, 'nodeSpacing': 82, 'rankSpacing': 54}}}%%
flowchart TD
  Prepare["Validate candidate guide"]
  Lock["Under the writer lock,<br/>stage both files and back up<br/>existing guide data"]
  Install["Replace the JSON guide"]
  Try{"Does the Markdown<br/>replacement succeed?"}
  Pair["Both files now hold the new guide"]
  Recover["Restore previous JSON or remove first-time JSON"]
  Prepare -->|"Candidate covers the selected Git diff"| Lock
  Lock --> Install --> Try
  Try -->|"Markdown replaced"| Pair
  Try -->|"Replacement raises<br/>an error"| Recover
```

> *Recovery starts after the JSON replacement succeeds. A successful rollback restores the previous guide pair or removes the new JSON on the first save.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **JSON** | The file format review tools read for the guide. |

### 5.2 The printed review report shows which files changed since they were viewed

After the author saves a diff guide<sup>G3</sup>, `review-summary.py` reads the JSON guide, the threads<sup>G8</sup>, and saved viewed records<sup>G9</sup>. For a viewed file with a saved content hash, it compares that hash with the current checkout. An edited `src/report.ts` then drops out of the viewed count and receives a warning marker when the report lists individual files. The report leaves the viewed records unchanged. The separate `viewed refresh` operation writes the new status when required. The saved `summary.md` describes the change itself.

### 5.3 The author reviews the walkthrough before replacing its Markdown and PDF

The author skill keeps the draft, screenshots, and preview PDFs outside the repository and review directory<sup>G5</sup>. Four passes check the background context, clarity, technical claims, and the rendered document. The publishing steps follow the order in `agent-skills/public-skills/skills/review-prep/modes/walkthrough.md`.

```mermaid
%%{init: {'themeVariables': {'fontSize': '13px'}, 'state': {'nodeSpacing': 100, 'rankSpacing': 84}, 'flowchart': {'wrappingWidth': 240, 'nodeSpacing': 100, 'rankSpacing': 84}}}%%
stateDiagram-v2
  state "Draft Markdown and<br/>screenshots under review" as Draft
  state "Approved screenshots<br/>available in the review directory" as Images
  state "New Markdown installed<br/>and earlier PDF still available" as Markdown
  state "New Markdown and<br/>compact PDF installed" as Complete
  Draft --> Images: Finish review and copy<br/>verified screenshots
  Images --> Markdown: Save Markdown with<br/>checked image links
  Markdown --> Complete: Successful conversion<br/>replaces the PDF
  Markdown --> Markdown: Conversion fails<br/>and the author can retry
```

> *During regeneration, the earlier PDF stays available while the workflow converts the newly saved Markdown.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **PDF** | The printable walkthrough<sup>G10</sup> rendered from Markdown. |

#### Step 1. `modes/walkthrough.md`

The workflow gives its independent readers a temporary draft, copies of any screenshots it will reuse, and preview renders. The previous walkthrough<sup>G10</sup> retains its own Markdown and images while the readers check the draft.

#### Step 2. `save-artifact.py --assets-dir`

The command creates or locates the screenshot directory when the draft links local images. The author copies and verifies the images separately. Suppose the previous walkthrough<sup>G10</sup> links `walkthrough-assets/filter.png`. If the approved screenshot has different bytes, the author saves it under a fresh name such as `filter-revised.png`, updates the draft link, and verifies the destination image. When the bytes match, the author can reuse the existing filename.

#### Step 3. `save-artifact.py walkthrough.md`

The writer replaces `walkthrough.md` with the approved draft linking `filter-revised.png` after the author has verified the image. The previously saved PDF stays in place during this step.

#### Step 4. `render-pdf.py`

The renderer converts the saved walkthrough<sup>G10</sup>, including its new image link, into a temporary compact PDF. It replaces the final PDF after conversion succeeds and produces a nonempty file.

### 5.4 The author saves each new screenshot before the Markdown links to it

During regeneration, the installed walkthrough<sup>G10</sup> keeps its original screenshots until the author replaces its Markdown. If an image copy fails, the workflow stops before saving that Markdown. If Markdown publication fails after the copy, the new image may be present without a link and the previous walkthrough still points to its original bytes.

### 5.5 The previous PDF remains available if conversion fails

The same approved Markdown is already available when PDF conversion begins. If conversion fails during regeneration, the newly saved Markdown and prior PDF are both present. The author can retry conversion from the saved Markdown.

## 6. Reviewers and engineers share local discussion threads

The reviewer can record findings<sup>G4</sup> for a Git comparison<sup>G2</sup> without a prepared guide. The engineer reads the same local threads<sup>G8</sup> and selects those that are open and end with a human message.

### 6.1 The reviewer records findings for a local diff or pull request

For a local diff, the skill uses the current Git worktree. For a pull request, `review-critique` reads metadata for the GitHub repository configured as `origin`, then fetches the pull request head and base through Git to review in a worktree. The skill sets `GH_REPO` when calling the metadata helper, and `gh pr view` inherits it. When `gh` is unavailable, the command fails, or its output fails JSON parsing, the helper tries the GitHub REST API using `origin`. The metadata supplies the base ref<sup>G1</sup>.

A finding<sup>G4</sup> is a local thread<sup>G8</sup> with severity and a location. An existing finding for the same problem on the same file with overlapping lines suppresses a duplicate, even after resolution. For a file- or diff-level finding, the existing concern can also suppress a duplicate.

### 6.2 The engineer answers open threads whose latest message is human

At the start of a response round, the review store<sup>G7</sup> selects open threads<sup>G8</sup> whose latest message came from a human. That rule covers findings<sup>G4</sup> as well as comments. The filter lives in the existing helper.

**File: `agent-skills/public-skills/review-protocol/tools/review_store_lib/operations.py`**

```python {13}
def list_threads(
    review_dir: Path,
    *,
    open_human_only: bool = False,
    file_path: str | None = None,
    category: str | None = None,
) -> dict[str, Any]:
    ...
    if open_human_only:
        filtered = [
            thread
            for thread in filtered
            if thread["state"] == "open" and thread["messages"][-1]["authorRole"] == "human"
        ]
    ...
```

An agent’s new finding<sup>G4</sup> is visible in the thread<sup>G8</sup> list. When a human asks whether it applies to staged changes, the next engineer run selects it. The engineer can answer the question without editing code. The agent’s reply becomes the latest message, so the next run skips the thread while it remains open for human verification. For a thread selected in the current round, the engineer can resolve it after replying if the caller or the latest human message explicitly asks.

```mermaid
%%{init: {'themeVariables': {'fontSize': '12px'}, 'state': {'nodeSpacing': 160, 'rankSpacing': 230}, 'flowchart': {'wrappingWidth': 240, 'nodeSpacing': 160, 'rankSpacing': 230}}}%%
stateDiagram-v2
  state "Open with latest message<br/>from an agent" as Agent
  state "Open with latest message<br/>from a human" as Human
  state "Thread resolved<br/>on explicit request" as Resolved
  Agent --> Human: Human sends a follow-up
  Human --> Agent: Engineer replies
  Human --> Resolved: Engineer replies and<br/>applies explicit request
```

> *The latest author determines whether the engineer selects an open thread<sup>G8</sup>. Resolving the thread keeps it out of later response rounds.*

### 6.3 The engineer commits, stages, or leaves fixes unstaged according to the Git comparison

When a human asks for a code change, the engineer follows explicit user or project instructions first. By default, the engineer commits checked fixes locally for a base-ref comparison<sup>G2</sup>, leaves fixes unstaged for `.` and `working`, and stages fixes for `staged`. A file with earlier uncommitted changes stays out of automatic staging and commits. After editing code, the engineer refreshes the viewed records<sup>G9</sup> and checks any existing guide for missing and extra paths. The author skill handles guide regeneration.

## 7. Pull request CI checks that each skill works in isolation

The repository exposes the public skill folders through discovery links under `.agents/skills/`, `.claude/skills/`, `.cursor/skills/`, and `.opencode/skills/`.

The repository sync script copies the Python review store<sup>G7</sup> from the protocol tools into all three skill folders. It copies the author skill’s prose rules into the reviewer and engineer folders. Check mode compares those copies with their sources, including each helper file’s owner execute permission.

The standalone install test copies one skill folder at a time into scratch. It runs the copied skill's Python tests where present, runs the helper's help command, and resolves a review directory<sup>G5</sup> against a small Git repository. Other tests scan for commands that use the viewer or run the legacy or sibling skills, and for local paths that break outside the repository. These checks target known commands and syntax patterns, so passing them is not a general proof about every command an agent could issue. The `review-skills` job in `.github/workflows/pr-develop.yaml` runs the suite even for documentation-only pull requests.

## 8. Decisions

- **Each skill carries a copy of the review store<sup>G7</sup>.** Requiring a separately installed common helper would add a runtime dependency to each public skill. Revisit that choice if the skill installer can install and pin shared dependencies.
- **The guide writer renders Markdown from validated JSON.** Maintaining two handwritten guides could let their file lists diverge. Revisit the derived Markdown if all supported readers can render the JSON directly.
- **After answering an open review thread<sup>G8</sup>, the engineer leaves it open for the human reviewer to verify.** Closing every replied-to thread would exclude later human messages on resolved threads from the response round. A future protocol with an explicit verification state could support a different default.

## 9. Deliberately not handled

Pull request critique reads metadata and fetches commits from GitHub. The three skills keep review findings<sup>G4</sup> and engineer replies in the local review directory<sup>G5</sup>.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. From the root of this revision, use Python 3.10 or later and Git. Check the vendored bytes and helper owner execute permissions. Expect an in-sync message.

   ```sh
   python3 agent-skills/tests/review-skills/sync_review_skills.py --check
   ```

2. Run the focused test suite from the repository root with pnpm installed. Expect the protocol helper tests, packaged script tests, and the cross-folder checks to pass. These include the injected Markdown replacement and PDF conversion failures in `agent-skills/public-skills/skills/review-prep/scripts/tests/test_save_artifact.py` and `agent-skills/public-skills/skills/review-prep/scripts/tests/test_render_pdf.py`.

   ```sh
   pnpm test:review-skills
   ```

3. In a clean, disposable checkout of this revision, use a host that discovers the repository’s installed skills. Add a TypeScript file that exports an interface without a documentation comment, which violates the public-interface comment rule in `AGENTS.md`. Set the same absolute state directory in the shell and all three skill invocations. Confirm the fixture appears as an untracked file.

   ```sh
   printf 'export interface ReviewFixture { label: string }\n' > review-fixture.ts
   export XDG_STATE_HOME="$(mktemp -d)"
   command -v markdown-to-pdf
   git status --short
   ```

4. Invoke the author skill. Expect `guide.json`, `guide.md`, `summary.md`, `test-plan.md`, the walkthrough<sup>G10</sup> Markdown, and the compact PDF under the reported review directory<sup>G5</sup>. Reprint the report and confirm their modification times stay the same.

   > /review-prep .

   > /review-prep summary .

5. Invoke the reviewer skill. Expect a local finding<sup>G4</sup> on the test file and an unchanged Git status.

   > /review-critique .

   - **Before this change:** the legacy critique mode recorded findings<sup>G4</sup> and ran artifact preparation as part of the same workflow.
   - **Now:** the reviewer writes findings<sup>G4</sup> in the shared review directory<sup>G5</sup> and leaves guide and walkthrough<sup>G10</sup> files alone.

6. As the human reviewer, list the findings<sup>G4</sup> and copy the fixture finding’s ID. Use it in the second command to add a question to the thread<sup>G8</sup>.

   ```sh
   python3 agent-skills/public-skills/skills/review-critique/scripts/review_store.py --comparison . threads list --category finding
   ```

   ```sh
   python3 agent-skills/public-skills/skills/review-critique/scripts/review_store.py --comparison . threads reply '<thread-id>' --author reviewer --role human --body 'Does this finding apply to staged changes?'
   ```

7. Invoke the engineer skill on the same comparison<sup>G2</sup>. The thread<sup>G8</sup> stays open with the engineer’s reply as its latest message. The checkout stays as it was before the reply.

   > /review-respond .

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Base ref | A Git reference such as `develop` that names the branch or commit to compare against the current branch. The diff covers changes from their merge base to `HEAD`. |
| **G2** Comparison (Git comparison) | The set of Git changes a review covers, such as changes against another branch, all uncommitted changes, unstaged changes, or only staged changes. |
| **G3** Diff guide | An ordered grouping of the files in a review, with each changed path listed once. Tools read the JSON and reviewers can read the derived Markdown. |
| **G4** Finding | A code-review concern the reviewer skill saves locally. It includes a severity and the part of the diff where it applies. |
| **G5** Review directory | The local directory where the skills share materials and progress for one repository, branch, and Git comparison<sup>G2</sup>. |
| **G6** Review protocol | The rules for how tools locate review files and represent guides, discussions, and file-viewing progress. |
| **G7** Review store | The Python helper bundled in each review skill. It locates the review directory<sup>G5</sup> and reads or updates local review records. |
| **G8** Thread | A local conversation about part or all of the reviewed diff. It can be open or resolved and records who wrote each message. |
| **G9** Viewed record | A file’s saved review status and, when available, a hash of its contents when it was marked viewed. The skills use the hash to detect later changes. |
| **G10** Walkthrough | The document that explains how and why the changed system works. The author skill saves its Markdown and a printable PDF. |

</small>
