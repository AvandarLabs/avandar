import type { ExpectedDataPageWrite, EvalQuestion } from "../EvalQuestion";
import type { Verdict } from "../grading/ResultMatchers";
import type { EvalAnswer, EvalDataPageWrite } from "../harnesses/EvalHarness";
import type { EvalQueryResult } from "./EvalDatabase";

function _describeWrite(write: EvalDataPageWrite): string {
  return `${write.block.kind} on ${write.dataPageId} via ${write.via}`;
}

/** Where the one write went, and how: the target, the path, the kind. */
function _checkTarget({
  expected,
  write,
}: {
  expected: ExpectedDataPageWrite;
  write: EvalDataPageWrite;
}): Verdict | undefined {
  if (write.dataPageId !== expected.dataPageId) {
    return {
      pass: false,
      detail: `added to dashboard ${write.dataPageId}, expected ${expected.dataPageId}`,
    };
  }
  if (write.via !== expected.via) {
    return {
      pass: false,
      detail: `added via ${write.via}, expected via ${expected.via}`,
    };
  }
  if (write.block.kind !== expected.kind) {
    return {
      pass: false,
      detail: `added a ${write.block.kind}, expected a ${expected.kind}`,
    };
  }
  return undefined;
}

function _gradeExpectedWrite({
  question,
  expected,
  writes,
  truth,
}: {
  question: EvalQuestion;
  expected: ExpectedDataPageWrite;
  writes: readonly EvalDataPageWrite[];
  truth: Readonly<Record<string, EvalQueryResult>>;
}): Verdict {
  const [write, ...extraWrites] = writes;
  if (!write) {
    return { pass: false, detail: "added no block" };
  }
  if (extraWrites.length > 0) {
    return {
      pass: false,
      detail: `added ${writes.length} blocks: ${writes.map(_describeWrite).join("; ")}`,
    };
  }
  const targetVerdict = _checkTarget({ expected, write });
  if (targetVerdict) {
    return targetVerdict;
  }
  const blockVerdict = expected.checkBlock?.(write.block);
  if (blockVerdict && !blockVerdict.pass) {
    return blockVerdict;
  }
  if (write.block.kind !== "DataViz") {
    return blockVerdict ?? { pass: true, detail: _describeWrite(write) };
  }
  if (!write.result) {
    return { pass: false, detail: write.error ?? "the chart has no result" };
  }
  return question.grade({ result: write.result, truth });
}

/**
 * Grades a data page question's writes. Returns undefined when the question
 * expects no write and none was made, so the reply is graded as usual.
 */
export function gradeDataPageWrites(
  question: EvalQuestion,
  answer: EvalAnswer,
  truth: Readonly<Record<string, EvalQueryResult>>,
): Verdict | undefined {
  const writes = answer.dataPageWrites ?? [];
  const expected = question.expectedWrite;
  if (expected === undefined) {
    return undefined;
  }
  if (expected === "none") {
    return writes.length === 0
      ? undefined
      : {
          pass: false,
          detail: `added a block it was not asked for: ${writes.map(_describeWrite).join("; ")}`,
        };
  }
  return _gradeExpectedWrite({ question, expected, writes, truth });
}
