import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  titleBadge,
  children,
}: {
  title: string;
  description?: string;
  titleBadge?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        {/*
          El `h1` de la página. Es el escalón más alto de la escala y el único
          que llega a 2xl: hasta acá el 90% del producto estaba escrito en dos
          tamaños (`text-sm` y `text-xs`) y la jerarquía la cargaban el peso y
          el color, así que un título de pantalla y un dato auxiliar medían casi
          lo mismo.
        */}
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {titleBadge}
        </div>
        {description && (
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}
