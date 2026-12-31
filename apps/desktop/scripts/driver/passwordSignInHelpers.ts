/*
 * What a password form or a password operation looks like in a desktop build.
 * People sign in on the web page, so no desktop build may have either.
 */

/**
 * Password fields and password sign-ins in HTML and bundled scripts. The word
 * alone is allowed: the texts of the app talk about passwords, and React lists
 * the types of an input.
 */
const FORBIDDEN_PASSWORD_TEXT_PATTERNS: readonly RegExp[] = [
  /\btype\s*=\s*["'`]?password\b/i,
  /\btype["']?\s*:\s*[^,;{}]{0,80}["'`]password["'`]/,
  // One of the types that an assignment chooses from, but not a comparison.
  /\btype\s*=(?![=>])[^,;{}]{0,80}[?:|]\s*["'`]password["'`]/,
  /\bsetAttribute\s*\(\s*["'`]type["'`]\s*,[^;(){}]{0,80}["'`]password["'`]/,
  /PasswordInput/,
  /sign[-_]?in[-_]?with[-_]?password/i,
  // A password in the first object of the call, but not in an object inside it.
  // Those may hold one more object, such as the details about a new person.
  /\b(?:signUp|updateUser)\s*\(\s*\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*?\bpassword\b/,
  /grant_type["'`]?\s*[:=,]\s*["'`]?password/i,
  /\bauth\/v1\/token\b/,
];

/** Each command of the window has a permission, so its name shows up there. */
const FORBIDDEN_PASSWORD_ACL_PATTERNS: readonly RegExp[] = [
  /password/i,
  /credential/i,
];

/**
 * Text of a password sign-in that stays in a binary without symbols. The
 * sign-in of the browser uses `auth/v1/oauth/token`, so the plain token address
 * belongs to a password sign-in, also when the rest of the request is put
 * together from separate parts.
 */
const FORBIDDEN_PASSWORD_BINARY_MARKERS: readonly string[] = [
  "auth/v1/token",
  "grant_type=password",
  "sign_in_with_password",
  "signInWithPassword",
];

/**
 * Finds password forms and password operations in one text file of a desktop
 * build. `inspectTextForForbiddenPatterns` checks a release with it, and
 * `assertNoPasswordSignIn` a driver build.
 */
export function inspectTextForPasswordSignIn(
  options: Readonly<{ label: string; content: string; isAclFile: boolean }>,
): string[] {
  const patterns = options.isAclFile
    ? FORBIDDEN_PASSWORD_ACL_PATTERNS
    : FORBIDDEN_PASSWORD_TEXT_PATTERNS;
  return patterns
    .filter((pattern) => {
      return pattern.test(options.content);
    })
    .map((pattern) => {
      return `forbidden password sign-in (${pattern.source}) in ${options.label}`;
    });
}

/**
 * Finds password operations in one executable of a desktop build.
 * `inspectBinaryForMarkers` checks a release with it, and
 * `assertNoPasswordSignIn` a driver build.
 */
export function inspectBinaryForPasswordSignIn(
  options: Readonly<{ label: string; bytes: Buffer }>,
): string[] {
  return FORBIDDEN_PASSWORD_BINARY_MARKERS.filter((marker) => {
    return options.bytes.includes(marker);
  }).map((marker) => {
    return `forbidden password sign-in "${marker}" in executable ${options.label}`;
  });
}
