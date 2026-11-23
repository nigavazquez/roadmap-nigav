import { BRAND_LOCKUP_SRC, BRAND_MARK_SRC, BRAND_NAME } from "@/config/brand";
import { cn } from "@/lib/utils";

/** Estilos de máscara, con el prefijo -webkit- para Safari viejo. */
function maskStyle(src: string): React.CSSProperties {
  const url = `url(${src})`;
  return {
    maskImage: url,
    WebkitMaskImage: url,
    maskSize: "contain",
    WebkitMaskSize: "contain",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
    maskPosition: "center",
    WebkitMaskPosition: "center",
  };
}

/**
 * Monograma DA. Toma el color del texto que lo rodea (`bg-current` sobre la
 * máscara), así que el mismo archivo sirve sobre el sidebar oscuro y sobre
 * fondo claro.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label={BRAND_NAME}
      className={cn("inline-block shrink-0 bg-current", className)}
      style={maskStyle(BRAND_MARK_SRC)}
    />
  );
}

/** Logo completo: monograma con la palabra debajo. */
export function BrandLockup({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label={BRAND_NAME}
      className={cn("inline-block bg-current", className)}
      style={maskStyle(BRAND_LOCKUP_SRC)}
    />
  );
}
