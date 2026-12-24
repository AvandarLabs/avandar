// Text for captions, labels and closing cards. Scene files pass plain text,
// and captions may use `**bold**`. Everything else is escaped, so app data
// shown in the overlay can never inject markup into it.

/** Escapes the characters HTML treats specially. */
export function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Converts caption text to overlay HTML: escaped, with `**x**` as `<b>`. */
export function captionToHtml(text) {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
}

/** Converts caption text to the plain text logged for the SRT sidecar. */
export function captionToPlainText(text, step) {
  const plain = String(text).replace(/\*\*(.+?)\*\*/g, "$1");
  return step ? `${step}: ${plain}` : plain;
}

/**
 * Builds the closing card's inner HTML from a title, optional label/value
 * rows (a bug's steps, expected and actual) and optional bullet points (a
 * feature's summary). Every value is escaped.
 */
export function buildCardHtml({ title, rows = [], points = [] }) {
  const heading = `<h1>${escapeHtml(title)}</h1>`;
  const table = rows.length
    ? `<table>${rows
        .map(([label, value]) => {
          return `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`;
        })
        .join("")}</table>`
    : "";
  const list = points.length
    ? `<ul>${points.map((point) => `<li>${escapeHtml(point)}</li>`).join("")}</ul>`
    : "";
  return `${heading}${table}${list}`;
}
