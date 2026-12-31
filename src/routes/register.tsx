import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { getDesktopAuthorizePath } from "@/lib/auth/getDesktopAuthorizePath/getDesktopAuthorizePath";
import { RegisterView } from "@/views/RegisterView/RegisterView";

/** Loads the account registration form and its route checks. */
export const Route = createFileRoute("/register")({
  component: RegisterView,
  validateSearch: z.object({
    email: z.email().optional(),
    redirect: z.string().optional(),
  }),
  beforeLoad: async ({ search }) => {
    const session = await AuthClient.getCurrentSession();
    if (session?.user) {
      throw redirect({ to: getDesktopAuthorizePath(search.redirect) ?? "/" });
    }
  },
});
