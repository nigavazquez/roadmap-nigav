/**
 * Catálogo de destinos de un proyecto. Los destinos NO son una entidad de base:
 * se guardan como `Project.destinations: String[]`, con el mismo criterio que
 * `Squad.tribes`. Esta lista curada alimenta el selector del alta de proyecto.
 *
 * Existen porque el proceso se ramifica por país: un mismo producto se
 * certifica distinto y viaja distinto según a dónde va. El tránsito medido en
 * el seguimiento real es 75 días a Argentina, 55 a México y 66 a Colombia, y
 * la certificación médica tarda 60 días en AR y COL contra 150 en MEX.
 *
 * Edge-safe: no importar Prisma ni server-only acá.
 */

export type Destination = {
  /// Código corto, y el valor que se guarda. Es lo que usa la planilla de
  /// seguimiento, así que migrar desde ella no necesita traducción.
  code: string;
  label: string;
};

export const DESTINATIONS: Destination[] = [
  { code: "ARG", label: "Argentina" },
  { code: "MEX", label: "Mexico" },
  { code: "COL", label: "Colombia" },
];

export const DESTINATION_CODES: string[] = DESTINATIONS.map((d) => d.code);

export function isKnownDestination(code: string): boolean {
  return DESTINATION_CODES.includes(code);
}

export function destinationLabel(code: string): string {
  return DESTINATIONS.find((d) => d.code === code)?.label ?? code;
}
