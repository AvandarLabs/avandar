import { fireEvent } from "@testing-library/react";

/**
 * Types text into an input one character at a time, each time extending what
 * the input shows, as a browser does. Use it when a test must catch an input
 * that drops or reverts keystrokes: one `fireEvent.change` with the whole
 * text cannot.
 */
export function typeCharacters(
  input: HTMLInputElement | HTMLTextAreaElement,
  text: string,
): void {
  [...text].forEach((character) => {
    fireEvent.change(input, { target: { value: input.value + character } });
  });
}
