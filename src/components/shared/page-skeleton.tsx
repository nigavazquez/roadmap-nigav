import { Skeleton } from "@/components/ui/skeleton";

/**
 * Esqueleto de carga con la forma de la pantalla que viene.
 *
 * Había uno solo, a nivel del grupo de rutas, con forma de tablero de métricas:
 * se mostraba igual en las veinte secciones, así que al entrar a una tabla o al
 * Gantt aparecía una grilla de ocho tarjetas que después no existía. Un
 * esqueleto que miente sobre lo que viene es peor que no tener ninguno, porque
 * la pantalla se reacomoda entera cuando llegan los datos.
 *
 * `variant` elige la forma. Cada sección declara la suya en su `loading.tsx`.
 */
export function PageSkeleton({
  variant,
  rows = 8,
}: {
  variant: "stats" | "cards" | "table" | "board" | "chart";
  rows?: number;
}) {
  return (
    <div>
      {/* Encabezado: título y descripción, igual en todas. */}
      <div className="mb-6 space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>

      {variant === "stats" && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full" />
            ))}
          </div>
          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Skeleton className="h-64 lg:col-span-2" />
            <Skeleton className="h-64" />
          </div>
        </>
      )}

      {variant === "cards" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-52 w-full" />
          ))}
        </div>
      )}

      {variant === "table" && (
        <div className="overflow-hidden rounded-lg border border-border">
          <Skeleton className="h-10 w-full rounded-none" />
          <div className="divide-y divide-border">
            {Array.from({ length: rows }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="hidden h-4 w-24 sm:block" />
                <Skeleton className="hidden h-4 w-20 md:block" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      )}

      {variant === "board" && (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex-1 space-y-2">
              <Skeleton className="h-6 w-full" />
              {Array.from({ length: 3 }).map((_, j) => (
                <Skeleton key={j} className="h-24 w-full" />
              ))}
            </div>
          ))}
        </div>
      )}

      {variant === "chart" && (
        <div className="flex gap-3">
          {/* Columna de nombres a la izquierda, barras a la derecha. */}
          <div className="w-[340px] shrink-0 space-y-2">
            {Array.from({ length: rows }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
          <div className="flex-1 space-y-2">
            {Array.from({ length: rows }).map((_, i) => (
              <Skeleton
                key={i}
                className="h-8"
                style={{
                  width: `${40 + ((i * 37) % 55)}%`,
                  marginLeft: `${(i * 23) % 30}%`,
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
