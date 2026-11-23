import { PageSkeleton } from "@/components/shared/page-skeleton";

/**
 * Respaldo para las secciones que no declaran el suyo. La forma de métricas es
 * la del panel principal; las secciones con otra forma —tablas, tarjetas, el
 * tablero, el Gantt— traen su propio `loading.tsx` al lado de su `page.tsx`.
 */
export default function Loading() {
  return <PageSkeleton variant="stats" />;
}
