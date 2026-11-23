/**
 * Límite de volumen por identidad.
 *
 * Vivía sólo en el servidor MCP, donde el problema era un asistente en bucle.
 * Es el mismo problema de las descargas: barren tablas enteras y una pestaña
 * recargando alcanza para dejar sin aire a quien está navegando, porque todo
 * comparte proceso en una máquina chica.
 *
 * Se cuenta **del lado del servidor** y no confiando en que el cliente se
 * modere. Y se prefiere rechazar diciendo cuándo reintentar antes que degradar
 * en silencio: quien recibe un error claro reintenta bien, quien recibe
 * lentitud reintenta peor.
 *
 * En memoria del proceso, a propósito: hoy hay una sola instancia, y una tabla
 * en la base agregaría una escritura por llamada para protegerse de un problema
 * de volumen. Si algún día hay varias instancias, el límite pasa a ser por
 * instancia, que sigue protegiendo aunque sea menos preciso — y está anotado
 * como el punto a revisar.
 */

export interface RateVerdict {
  allowed: boolean;
  /** Cuántas llamadas quedan en la ventana. */
  remaining: number;
  /** Segundos hasta que se pueda reintentar. Sólo cuando se rechaza. */
  retryAfterSeconds?: number;
}

export interface RateConfig {
  max: number;
  windowMs: number;
}

/** Marcas de tiempo de las llamadas recientes, por identidad. */
const hits = new Map<string, number[]>();

/**
 * Registra una llamada y dice si se permite.
 *
 * La identidad conviene que lleve prefijo del uso (`mcp:`, `export:`): son
 * presupuestos distintos y no tienen por qué gastarse entre sí.
 *
 * Una llamada rechazada **no** se registra: si contara, un cliente que insiste
 * se castigaría a sí mismo extendiendo la ventana para siempre, y no es lo que
 * se quiere — se quiere que espere y vuelva.
 */
export function checkRate(
  identity: string,
  { max, windowMs }: RateConfig,
  now = Date.now()
): RateVerdict {
  const desde = now - windowMs;
  const previas = (hits.get(identity) ?? []).filter((t) => t > desde);

  if (previas.length >= max) {
    hits.set(identity, previas);
    const masVieja = previas[0];
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((masVieja + windowMs - now) / 1000)),
    };
  }

  previas.push(now);
  hits.set(identity, previas);
  return { allowed: true, remaining: max - previas.length };
}

/** Sólo para las pruebas: deja el contador en cero. */
export function resetRateLimit(): void {
  hits.clear();
}
