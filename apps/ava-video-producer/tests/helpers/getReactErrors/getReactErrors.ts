import * as React from "react";

/**
 * Runs a drawing and returns what React complained about meanwhile, for
 * example a list without keys. Only React's development build complains, so
 * this fails under the production build instead of finding nothing to report.
 */
export function getReactErrors(draw: () => void): string[] {
  if (!("act" in React) || !React.act) {
    throw new Error("Only React's development build reports its errors");
  }
  const errors: string[] = [];
  const original = console.error;
  console.error = (...messages: unknown[]) => {
    errors.push(messages.join(" "));
  };
  try {
    draw();
  } finally {
    console.error = original;
  }
  return errors;
}
