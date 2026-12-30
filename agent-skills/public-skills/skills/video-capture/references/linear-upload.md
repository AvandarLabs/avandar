# Upload to Linear so the video plays inline

A bare markdown link to an mp4 may render only as a file link. A comment body
that holds a `linear-embed` video node plays inline in the issue.

Posting is outward-facing: confirm with the user before posting, unless they
already asked for the video on that issue.

1. **Get an upload URL.** With the Linear MCP, call `prepare_file_upload` with
   the file name, `contentType: "video/mp4"`, and the size in bytes
   (`stat -f %z file.mp4` on macOS, `stat -c %s file.mp4` on Linux). It
   returns a signed `uploadUrl`, the headers to send, and the `assetUrl`.
2. **Upload the bytes** with every header it returned:

   ```sh
   curl -sS -X PUT --data-binary @out/name.mp4 \
     -H "content-type: video/mp4" \
     -H "<each returned header>: <value>" \
     -o /dev/null -w "%{http_code}\n" "<uploadUrl>"
   ```

   A `200` means the upload landed. The signed URL expires within minutes, so
   upload right after step 1.
3. **Post the comment** with `save_comment`. Put the embed on its own lines,
   and a plain link after it as a fallback:

   ```text
   **Bug report video (captioned, 62 s)**

   <linear-embed node-type="video">{"uploadState":"finished","uploadId":null,"src":"<assetUrl>","title":"name.mp4","size":<bytes>,"controls":true,"width":1600,"height":1000,"mimetype":"video/mp4"}</linear-embed>

   If the player does not show: [name.mp4](<assetUrl>)
   ```

   Use the recording's real width and height (the scene's viewport).
4. **Check it saved as a video node.** Read the comment back with
   `list_comments`: the body should still hold the `linear-embed` element.

To replace an earlier video, update that comment with `save_comment` and its
id instead of adding a new one, unless the user wants both.
