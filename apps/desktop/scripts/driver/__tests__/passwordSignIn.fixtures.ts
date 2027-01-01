/*
 * Files of a desktop build with and without a password sign-in, for the tests
 * of the release guard and of the driver build.
 */

/** What starts a native executable for a Mac. */
const EXECUTABLE_HEADER = "\xcf\xfa\xed\xfe";

/** Files that add a password form or a password operation to a build. */
type PasswordSignInCase = {
  problem: string;
  files: Readonly<Record<string, string>>;
};

function _makeScriptCase(
  options: Readonly<{ problem: string; script: string }>,
): PasswordSignInCase {
  return {
    problem: options.problem,
    files: { "Contents/Resources/assets/app.js": options.script },
  };
}

function _makePermissionCase(
  options: Readonly<{ problem: string; permission: string }>,
): PasswordSignInCase {
  return {
    problem: options.problem,
    files: {
      "Contents/Resources/capabilities/main.json": JSON.stringify({
        identifier: "main",
        permissions: ["core:default", options.permission],
      }),
    },
  };
}

function _makeExecutableCase(
  options: Readonly<{ problem: string; text: string }>,
): PasswordSignInCase {
  return {
    problem: options.problem,
    files: {
      "Contents/MacOS/avandar-desktop": `${EXECUTABLE_HEADER}${options.text}\0`,
    },
  };
}

/** A file of a desktop build with a password form or a password operation. */
export const PASSWORD_SIGN_IN_CASES: readonly PasswordSignInCase[] = [
  _makeScriptCase({
    problem: "a password field",
    script: 'e.jsx("input",{name:"password",type:"password"})',
  }),
  {
    problem: "a password field in HTML",
    files: {
      "Contents/Resources/assets/form.html": '<input type="password">',
    },
  },
  _makeScriptCase({
    problem: "a password field that can show its text",
    script: 'e.jsx("input",{type:r?"text":"password"})',
  }),
  _makeScriptCase({
    problem: "a password field that a script switches",
    script: 'n.type=r?"text":"password";',
  }),
  _makeScriptCase({
    problem: "a password field from a template text",
    script: "n.type=`password`;",
  }),
  _makeScriptCase({
    problem: "a password field from an attribute call",
    script: 'n.setAttribute("type","password");',
  }),
  _makeScriptCase({
    problem: "a password field of the component library",
    script: 'n.displayName="@x/PasswordInput";',
  }),
  _makeScriptCase({
    problem: "a password sign-in of the window",
    script: "await c.auth.signInWithPassword({email:e,password:p});",
  }),
  _makeScriptCase({
    problem: "a password sign-up of the window",
    script: "await c.auth.signUp({email:e,password:p});",
  }),
  _makeScriptCase({
    problem: "a password sign-up with details about the person",
    script: "await c.auth.signUp({options:{data:{a:1}},password:p});",
  }),
  _makeScriptCase({
    problem: "a new password from the window",
    script: "await c.auth.updateUser({data:{a:1},password:p});",
  }),
  _makeScriptCase({
    problem: "a password grant in separate parts",
    script: 'u.searchParams.set("grant_type","password");',
  }),
  _makeScriptCase({
    problem: "a token request without the sign-in of the browser",
    script: "fetch(`${b}/auth/v1/token`,{method:m,body:f});",
  }),
  _makeScriptCase({
    problem: "a token request with an address relative to the server",
    script: 'fetch(new URL("auth/v1/token",b),{method:m,body:f});',
  }),
  _makePermissionCase({
    problem: "a password command that the window may call",
    permission: "session-check-password",
  }),
  _makePermissionCase({
    problem: "a command with credentials that the window may call",
    permission: "allow-session-sign-in-with-credentials",
  }),
  _makeExecutableCase({
    problem: "a password sign-in of the host",
    text: "/auth/v1/token?grant_type=password",
  }),
  _makeExecutableCase({
    problem: "a password sign-in of the host in separate parts",
    text: "/auth/v1/token\0grant_type\0password",
  }),
  _makeExecutableCase({
    problem: "a token request of the host with a relative address",
    text: "auth/v1/token\0refresh_token",
  }),
];

/** Text of a real desktop build that has no password form. */
export const FILES_WITHOUT_PASSWORD_SIGN_IN: Readonly<Record<string, string>> =
  {
    "Contents/Resources/assets/client.js":
      'const t={number:!0,password:!0,text:!0};if(l.type==="url"||l.type==="password")u();',
    "Contents/Resources/assets/template.js":
      "if(l.type===`url`||l.type===`password`)u();",
    "Contents/Resources/assets/comparisons.js":
      'const type=l.type==="password";n.kind=l.type==="url"?"text":"password";',
    "Contents/Resources/assets/browser-sign-in.js":
      'fetch(new URL("auth/v1/oauth/token",b));fetch(`${b}/auth/v1/oauth/token`);',
    "Contents/Resources/assets/messages.js":
      '{"a":["Reset password"],"b":["Avandar could not use your computer\'s password storage"]}',
    "Contents/MacOS/avandar-desktop": `${EXECUTABLE_HEADER}/auth/v1/oauth/token\0auth/v1/oauth/token\0grant_type\0refresh_token\0credential_store_locked\0`,
  };
