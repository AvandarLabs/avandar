/**
 * Startup failures of `bootstrap.test.tsx` and `bootstrap.session.test.tsx` by
 * error code, with the Spanish cause and next step that each alert must show.
 */

import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import { activateLocale } from "@/i18n/i18n";
import { DesktopDiagnostics } from "../DesktopDiagnostics";
import { expectNoVisibleErrorCodes } from "./bootstrap.copy.fixtures";
import { makeHostSnapshot, makeSinglePartState } from "./bootstrap.fixtures";
import { bootDesktopWithSnapshot } from "./bootstrap.harness.fixtures";
import type {
  HostErrorCode,
  HostPartErrors,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { MockDesktopHost } from "./bootstrap.fixtures";

type PartErrorCase = {
  code: HostErrorCode;
  part: Part;
  retryable: boolean;
  cause: string;
  nextStep: string;
};

const SPANISH_TITLES: Record<Part, string> = {
  session: "No se pudo iniciar tu sesión de cuenta",
  database: "No se pudo abrir el almacenamiento local",
  query: "No se pudieron iniciar las consultas locales",
};

/** Each startup failure that has its own cause and recovery. */
export const PART_ERROR_CASES: readonly PartErrorCase[] = [
  {
    code: "profile_in_use",
    part: "session",
    retryable: true,
    cause: "Otra copia abierta de Avandar está usando tus datos",
    nextStep: "Cierra esa copia y selecciona Reintentar",
  },
  {
    code: "storage_unavailable",
    part: "database",
    retryable: true,
    cause: "Avandar no pudo usar su almacenamiento en este equipo",
    nextStep: "Comprueba que tienes permiso para abrir la carpeta",
  },
  {
    code: "storage_unavailable",
    part: "session",
    retryable: true,
    cause: "Avandar no pudo usar el almacén de contraseñas de tu equipo",
    nextStep: "Comprueba que ambos están disponibles",
  },
  {
    code: "storage_unavailable",
    part: "session",
    retryable: false,
    cause: "Avandar no pudo usar el almacén de contraseñas de tu equipo",
    nextStep: "reinicia Avandar",
  },
  {
    code: "insufficient_space",
    part: "database",
    retryable: true,
    cause: "no tiene suficiente espacio libre en disco",
    nextStep: "Libera espacio y selecciona Reintentar",
  },
  {
    code: "profile_lease_lost",
    part: "session",
    retryable: false,
    cause: "Avandar perdió su acceso protegido a tus datos",
    nextStep: "Cierra todas las copias abiertas de Avandar",
  },
  {
    code: "credential_store_locked",
    part: "session",
    retryable: true,
    cause: "El almacén de contraseñas de tu equipo está bloqueado",
    nextStep: "Desbloquéalo y selecciona Reintentar",
  },
  {
    code: "credential_access_denied",
    part: "session",
    retryable: false,
    cause: "Avandar no tiene permiso para usar el almacén de contraseñas",
    nextStep: "Después, reinicia Avandar",
  },
  {
    code: "credential_access_denied",
    part: "session",
    retryable: true,
    cause: "No se permitió a Avandar usar tu inicio de sesión guardado",
    nextStep: "permite el acceso cuando tu equipo lo pida",
  },
  {
    code: "session_not_configured",
    part: "session",
    retryable: false,
    cause: "A esta copia de Avandar le falta la configuración",
    nextStep: "Descarga Avandar de nuevo",
  },
];

/** Keeps the cause after a failed Retry, and adds what to do next. */
export async function expectCauseKeptAfterFailedRetry(
  hostController: MockDesktopHost,
): Promise<void> {
  const parts = makeSinglePartState({ part: "session", state: "failed" });
  const partErrors: HostPartErrors = {
    session: { code: "profile_in_use", retryable: true, details: {} },
  };
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({ seq: 1, parts, partErrors }),
  });
  expect(screen.getByRole("alert")).not.toHaveTextContent(/last try/i);
  hostController.setSnapshotHandler(async () => {
    return makeHostSnapshot({ seq: 3, parts, partErrors });
  });
  hostController.setRetryHandler(async () => {
    hostController.emitHostEvent({
      seq: 2,
      kind: "parts",
      payload: makeSinglePartState({ part: "session", state: "starting" }),
    });
    hostController.emitHostEvent({
      seq: 3,
      kind: "parts",
      payload: { ...parts, partErrors },
    });
    return undefined;
  });
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      /the last try did not work.*restart your computer.*contact support/i,
    );
  });
  expect(screen.getByRole("alert")).toHaveTextContent(
    /another open copy of Avandar .* close that copy, then select Retry/i,
  );
  expect(screen.getByRole("button", { name: "Retry" })).toBeVisible();
}

/** Boots in Spanish with one failure and checks its alert and side effects. */
export async function expectTranslatedPartError(options: {
  hostController: MockDesktopHost;
  testCase: PartErrorCase;
}): Promise<void> {
  const { hostController, testCase } = options;
  const { code, part, retryable, cause, nextStep } = testCase;
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({
      seq: 1,
      parts: makeSinglePartState({ part, state: "failed", fallback: "ready" }),
      partErrors: { [part]: { code, retryable, details: {} } },
    }),
  });
  // Mounting the app activates its default locale.
  await act(async () => {
    await activateLocale("es");
  });
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent(SPANISH_TITLES[part]);
  expect(alert).toHaveTextContent(cause);
  expect(alert).toHaveTextContent(nextStep);
  expect(alert).not.toHaveTextContent(/[/\\][A-Za-z]|@/);
  expectNoVisibleErrorCodes(document.body);
  expect(DesktopDiagnostics.getSnapshot().entries).toEqual([
    { scope: "part", part, code, retryable },
  ]);
  if (retryable) {
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => {
      expect(hostController.retried).toEqual([part]);
    });
  } else {
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
  }
  // The window has no command that could reset or delete stored work.
  expect(new Set(hostController.order)).toEqual(
    new Set([
      "listen:host:event",
      "invoke:host_snapshot",
      "invoke:session_snapshot",
      "invoke:host_set_menu",
      ...(retryable ? ["invoke:host_retry"] : []),
    ]),
  );
}
