# Git policy

How a round of fixes reaches Git, so the result stays visible to the
comparison under review. Apply the first rule that fits.

1. **Explicit instructions first.** An instruction from the user, or from the
   host's project or user instruction files, that sets or restricts commit
   behavior wins. A rule such as "never commit on `main`" counts as one.
2. **Otherwise, use the comparison's default:**

   | Comparison | Default |
   | --- | --- |
   | `<base-ref>` | Run the project's relevant checks, then create one focused local commit for the round, following the repository's commit message convention when it documents one |
   | `.` or `working` | Leave the edits unstaged, with new files untracked |
   | `staged` | `git add` every file the round modified or created. `git add -N` is not enough. Do not commit. |

3. **Touch only this round's files.** Record `git status --porcelain` before
   the first edit, and commit or stage only the paths this round changed. A
   path that already carried uncommitted changes before the round is edited
   but never auto-committed or auto-staged; the reply and the report say so.
4. **When checks fail** on a base-ref comparison and the agent cannot fix
   them, nothing is committed. The edits stay unstaged, and the reply and the
   report state the failure.
5. **Check before replying.** Inspect `git status` before writing replies.
6. **Hard boundaries.** Never push, merge, rebase onto a remote, or post or
   change anything on the forge.
