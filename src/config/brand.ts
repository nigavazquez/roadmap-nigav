/**
 * Identidad del producto en un solo lugar.
 *
 * Vive en `config/` y no importa nada: lo consumen tanto componentes de
 * cliente como el mailer, los exports y el metadata del layout.
 */
export const BRAND_NAME = "Roadmap IT";

/**
 * Nombre con el área, para títulos y pies de firma.
 *
 * Decía "Infraestructura IT" de cuando la aplicación era de un solo equipo. Hoy
 * la usan seis tribus, y firmar todo a nombre de una sola es decirle a las otras
 * cinco que están de invitadas.
 */
export const BRAND_FULL = `${BRAND_NAME} · Technology area`;

/**
 * Rutas de los assets de marca. Son máscaras alfa (blanco con el alfa de la
 * tinta), no imágenes con color propio: el logo original venía con fondo
 * blanco opaco y sobre el sidebar oscuro habría quedado un recuadro blanco.
 * Pintados con `mask-image` + `bg-current`, toman el color del contexto y
 * sirven igual en claro y en oscuro con un solo archivo.
 */
export const BRAND_MARK_SRC = "/brand/mark.svg";
export const BRAND_LOCKUP_SRC = "/brand/lockup.svg";

/**
 * Colores de marca en hexadecimal, para lo que **no puede leer los tokens CSS**:
 * el HTML de los correos y el PDF ejecutivo, que se arman fuera del navegador.
 *
 * Existen porque el cambio de marca de agosto llegó a `globals.css` y no a
 * estos dos lugares: durante semanas la app se veía azul y lo que salía de
 * ella —la casilla de cualquiera, el PDF de una reunión de gerencia— seguía
 * llegando con el índigo viejo. Al no poder compartir el token, lo que se
 * comparte es esta constante; si el azul vuelve a cambiar, se cambia acá y
 * en `--primary`, y no hay un tercer lugar donde se esconda.
 */
export const BRAND_HEX = {
  /** Igual que `--primary` en globals.css. */
  primary: "#0273d9",
  foreground: "#0f172a",
  muted: "#475569",
  subtle: "#94a3b8",
  border: "#e2e8f0",
} as const;
