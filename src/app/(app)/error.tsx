"use client";

import { useEffect } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { unstable_isUnrecognizedActionError } from "next/navigation";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  /*
    La página es de un build anterior: se abrió antes de un deploy y lo que se
    envió llamó a una acción que el servidor nuevo ya no tiene. Reintentar no
    sirve —la pestaña sigue teniendo los IDs viejos—; recargar sí.
  */
  if (unstable_isUnrecognizedActionError(error)) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <span className="mb-3 flex size-12 items-center justify-center rounded-full tone-warning">
          <RefreshCw className="size-6" aria-hidden />
        </span>
        <h2 className="text-lg font-semibold">The app was updated</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          This page was opened before the update, so what you just sent did not go
          through. Reload the page and try again.
        </p>
        <Button className="mt-4" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <span className="mb-3 flex size-12 items-center justify-center rounded-full tone-danger">
        <TriangleAlert className="size-6" aria-hidden />
      </span>
      <h2 className="text-lg font-semibold">Something went wrong</h2>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        Something went wrong loading this section. You can retry; if it persists, contact an administrator.
      </p>
      <Button className="mt-4" onClick={reset}>
        Retry
      </Button>
    </div>
  );
}
