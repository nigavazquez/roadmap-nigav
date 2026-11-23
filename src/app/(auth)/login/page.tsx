import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/rbac/session";
import { signInAsDevUser, signInWithGoogle } from "@/lib/auth/actions";
import { ALLOWED_DOMAIN, isDevLoginEnabled } from "@/lib/auth/config";
import { listDevLoginUsers } from "@/lib/auth/dev-login";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { BrandLockup } from "@/components/shared/brand";
import { BRAND_NAME } from "@/config/brand";

export const metadata: Metadata = { title: "Sign in" };

const ERROR_MESSAGES: Record<string, string> = {
  AccessDenied: `Restricted access: only @${ALLOWED_DOMAIN}.`,
  Configuration:
    "Authentication configuration error. Contact an administrator.",
  OAuthAccountNotLinked:
    "This account is already linked to another sign-in method.",
  default: "Could not sign in. Try again.",
};

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.26 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  const { error } = await searchParams;
  const errorMessage = error
    ? ERROR_MESSAGES[error] ?? ERROR_MESSAGES.default
    : null;

  // Fuera de desarrollo esto es siempre una lista vacía y el bloque no se
  // dibuja: la pantalla queda exactamente como estaba.
  const devUsers = await listDevLoginUsers();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          {/*
            El logo completo hace de título: el nombre ya está dibujado en la
            marca, repetirlo en un <h1> al lado sería decirlo dos veces. El
            texto accesible viaja en el aria-label y en el sr-only.
          */}
          <h1 className="mb-3">
            <BrandLockup className="h-20 w-44 text-foreground" />
            <span className="sr-only">{BRAND_NAME}</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            Project management
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-6 shadow-sm">
          <h2 className="text-base font-semibold">Sign in</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Use your work account <strong>@{ALLOWED_DOMAIN}</strong>.
          </p>

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 rounded-md border tone-danger px-3 py-2 text-sm"
            >
              {errorMessage}
            </div>
          )}

          <form action={signInWithGoogle} className="mt-5">
            <Button
              type="submit"
              variant="secondary"
              size="lg"
              className="w-full"
            >
              <GoogleIcon />
              Continue with Google
            </Button>
          </form>

          {isDevLoginEnabled() && devUsers.length > 0 && (
            <div className="mt-5 rounded-md border border-dashed tone-warning p-3">
              <p className="text-xs font-semibold uppercase tracking-wide">
                Development only
              </p>
              <p className="mt-1 text-xs">
                You sign in as this person without going through Google. It is switched off with{" "}
                <code className="font-mono">ALLOW_DEV_LOGIN</code> and does not exist in production.
              </p>
              <form action={signInAsDevUser} className="mt-3 space-y-2">
                <Select
                  name="email"
                  aria-label="User to sign in as"
                  defaultValue={devUsers[0]?.email}
                >
                  {devUsers.map((u) => (
                    <option key={u.email} value={u.email}>
                      {u.name ?? u.email} · {u.role}
                    </option>
                  ))}
                </Select>
                <Button type="submit" variant="outline" className="w-full">
                  Sign in without Google
                </Button>
              </form>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Restricted to the Technology area.
        </p>
      </div>
    </div>
  );
}
