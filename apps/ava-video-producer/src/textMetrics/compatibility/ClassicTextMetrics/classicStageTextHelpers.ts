/** Authored box and readable size range for classic stage fitting. */
export type ClassicStageFitOptions = {
  lines: string[];
  width: number;
  height: number;
  requested?: number;
  minimum?: number;
};

/** Wrapped stage lines and the font size they fit at. */
export type FittedClassicStageLines = {
  fontSize: number;
  lines: string[];
};

type ClassicStageWrapOptions = {
  text: string;
  maxWidth: number;
  fontSize: number;
};

function _tryFitStageTextAtSize({
  lines,
  width,
  height,
  fontSize,
}: Readonly<{
  lines: string[];
  width: number;
  height: number;
  fontSize: number;
}>): FittedClassicStageLines | undefined {
  try {
    const wrapped = lines.flatMap((line) => {
      return wrapClassicStageText({
        text: line,
        maxWidth: width,
        fontSize,
      });
    });
    return wrapped.length && wrapped.length * fontSize * 1.22 <= height
      ? { fontSize, lines: wrapped }
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Conservative width estimate, used for a stable font size before rendering.
 */
export function getClassicStageTextUnits(text: string): number {
  return Array.from(text).reduce((sum, character) => {
    return (
      sum +
      (/[\s.,:;!'|ilI]/.test(character)
        ? 0.3
        : /[MW@%]/.test(character)
          ? 0.95
          : (character.codePointAt(0) ?? 0) > 0x2ff
            ? 1
            : 0.62)
    );
  }, 0);
}

/** Wraps text into estimated-width lines for classic scene layout. */
export function wrapClassicStageText({
  text,
  maxWidth,
  fontSize,
}: Readonly<ClassicStageWrapOptions>): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  words.forEach((word) => {
    if (getClassicStageTextUnits(word) * fontSize > maxWidth) {
      throw new Error(`Word is too long for the available text width: ${word}`);
    }
    const currentLine = lines.at(-1);
    if (!currentLine) {
      lines.push(word);
      return;
    }
    const candidateLine = `${currentLine} ${word}`;
    if (getClassicStageTextUnits(candidateLine) * fontSize <= maxWidth) {
      lines[lines.length - 1] = candidateLine;
      return;
    }
    lines.push(word);
  });
  return lines;
}

/** Returns wrapped lines and a font size that fit the scene text box. */
export function fitClassicStageTextLines({
  lines,
  width,
  height,
  requested = 92,
  minimum = 40,
}: Readonly<ClassicStageFitOptions>): FittedClassicStageLines {
  if (!Number.isFinite(requested)) {
    throw new Error("fontSize must be finite");
  }
  if (requested < minimum || requested > 160) {
    throw new Error(`fontSize must be from ${minimum} to 160`);
  }
  const stepCount = Math.floor(requested - minimum) + 1;
  const fitted = Array.from({ length: stepCount }, (_, offset) => {
    return requested - offset;
  }).reduce<FittedClassicStageLines | undefined>((match, fontSize) => {
    return match ?? _tryFitStageTextAtSize({ lines, width, height, fontSize });
  }, undefined);
  if (!fitted) {
    throw new Error(
      "Text cannot fit legibly; shorten the copy or split it across scenes",
    );
  }
  return fitted;
}
