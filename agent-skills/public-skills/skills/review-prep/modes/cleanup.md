# Cleanup

Prune the review directories left by deleted branches in the current
repository's bucket.

1. Run a dry run and read `stale`:

   ```bash
   python3 <skill-dir>/scripts/review_store.py cleanup
   ```

2. When the request was explicit, run
   `python3 <skill-dir>/scripts/review_store.py cleanup --apply` in the same
   turn: the explicit request is the authorization. Add `--include-detached`
   only when the request asks for detached-`HEAD` directories.
3. **Report** per [Cleanup report](../contracts/reporting.md#cleanup-report).

Cleanup acts only inside the current repository's bucket, through the helper,
which always skips dot-prefixed viewer-private directories. A stale branch
directory is never renamed to the current branch: the helper keys each
directory by a hash of its branch name and has no rename.
