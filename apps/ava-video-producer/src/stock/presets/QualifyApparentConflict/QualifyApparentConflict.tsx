import { ContextDivider } from "./ContextDivider";
import { ContextQualifier } from "./ContextQualifier";
import { ContextQuestion } from "./ContextQuestion";
import { ContextStatement } from "./ContextStatement";
import { JoiningBrace } from "./JoiningBrace";
import { useConflictLayout } from "./useConflictLayout";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./QualifyApparentConflict.schema";
import type { ReactNode } from "react";

/** Complete authored context-qualified claims. */
export type Props = GraphicProps & { input: Input };

/**
 * A question over two empty panels is answered by two claims, each shown
 * together with its own context, and by the qualifier that joins them.
 */
export function QualifyApparentConflict({
  input,
  frame,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const layout = useConflictLayout(input);
  return (
    <g>
      {input.statements.map((statement, index) => {
        return (
          <ContextStatement
            key={statement.id}
            {...{ statement, index, frame, accent, layout }}
          />
        );
      })}
      <ContextQuestion
        frame={frame}
        label={layout.question}
        markScale={layout.markScale}
      />
      {input.showCentralDivider ? (
        <ContextDivider {...{ frame, id, layout }} />
      ) : null}
      <JoiningBrace {...{ frame, id, accent, layout }} />
      <ContextQualifier {...{ frame, layout }} text={input.qualifier} />
    </g>
  );
}
