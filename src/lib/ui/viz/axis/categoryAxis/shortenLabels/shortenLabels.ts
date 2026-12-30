const ELLIPSIS = "…";

/** A label after shortening. */
export type ShortenedLabel = { text: string; isShortened: boolean };

type CutLabel = (
  options: Readonly<{ characters: readonly string[]; keptCount: number }>,
) => string;

type ShortenLabelsOptions = {
  labels: readonly string[];

  /** The most room each label may take, in the order of `labels`. */
  maxWidths: readonly number[];
  measureText: (text: string) => number;
};

function _cutEnd({
  characters,
  keptCount,
}: Readonly<{ characters: readonly string[]; keptCount: number }>): string {
  return `${characters.slice(0, keptCount).join("").trimEnd()}${ELLIPSIS}`;
}

function _cutMiddle({
  characters,
  keptCount,
}: Readonly<{ characters: readonly string[]; keptCount: number }>): string {
  const headCount = Math.ceil(keptCount / 2);
  const tailStart = characters.length - (keptCount - headCount);
  const head = characters.slice(0, headCount).join("").trimEnd();
  const tail = characters.slice(tailStart).join("").trimStart();
  return `${head}${ELLIPSIS}${tail}`;
}

/** Finds the most characters that fit. The lower bound must fit. */
function _findLargestFit({
  low,
  high,
  doesFit,
}: Readonly<{
  low: number;
  high: number;
  doesFit: (characterCount: number) => boolean;
}>): number {
  if (low >= high) {
    return low;
  }
  const middle = Math.ceil((low + high) / 2);
  return doesFit(middle)
    ? _findLargestFit({ low: middle, high, doesFit })
    : _findLargestFit({ low, high: middle - 1, doesFit });
}

function _shortenAll({
  labels,
  maxWidths,
  measureText,
  cut,
}: Readonly<ShortenLabelsOptions & { cut: CutLabel }>): ShortenedLabel[] {
  return labels.map((label, index) => {
    const maxWidth = maxWidths[index] ?? 0;
    if (measureText(label) <= maxWidth) {
      return { text: label, isShortened: false };
    }
    // Spreading keeps characters such as emoji whole.
    const characters = [...label];
    const keptCount = _findLargestFit({
      low: 0,
      high: characters.length - 1,
      doesFit: (characterCount) => {
        return (
          measureText(cut({ characters, keptCount: characterCount })) <=
          maxWidth
        );
      },
    });
    return { text: cut({ characters, keptCount }), isShortened: true };
  });
}

function _doDifferentLabelsReadTheSame({
  labels,
  shortenedLabels,
}: Readonly<{
  labels: readonly string[];
  shortenedLabels: readonly ShortenedLabel[];
}>): boolean {
  const labelByShortText = new Map(
    shortenedLabels.map(({ text }, index) => {
      return [text, labels[index]];
    }),
  );
  return shortenedLabels.some(({ text }, index) => {
    return labelByShortText.get(text) !== labels[index];
  });
}

/**
 * Shortens the labels of one chart that are wider than their room. A label
 * loses its end, unless that would make two different labels read the same.
 * Then every shortened label loses its middle, so labels that share a long
 * beginning, such as "Volunteer - Received" and "Volunteer - Approved", stay
 * apart.
 */
export function shortenLabels(
  options: Readonly<ShortenLabelsOptions>,
): ShortenedLabel[] {
  const endCutLabels = _shortenAll({ ...options, cut: _cutEnd });
  return _doDifferentLabelsReadTheSame({
    labels: options.labels,
    shortenedLabels: endCutLabels,
  })
    ? _shortenAll({ ...options, cut: _cutMiddle })
    : endCutLabels;
}
