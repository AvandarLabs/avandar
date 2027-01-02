import type { ReactNode } from "react";

type Props = { code: string };

/** Preserves a trailing empty line in the code block. */
export function ReaderCode({ code }: Readonly<Props>): ReactNode {
  return (
    <code>
      {code}
      {code.endsWith("\n") ? <br aria-hidden="true" /> : null}
    </code>
  );
}
