/** Personas para los selectores: primero las del squad, el resto por búsqueda. */

export type PersonRow = {
  id: string;
  name: string | null;
  email: string;
  squadId?: string | null;
};

export type PersonOption = { value: string; label: string };

const asOption = (u: PersonRow): PersonOption => ({
  value: u.id,
  label: u.name ?? u.email,
});

/**
 * Parte la gente en "los del squad" y "el resto".
 *
 * El resto no se pierde: queda detrás de la búsqueda del selector, porque el
 * trabajo que cruza equipos existe y esconderlo del todo sería mentir.
 *
 * Si el squad no tiene a nadie no hay a quién priorizar, y una lista corta vacía
 * con todos escondidos sería peor que la lista larga: en ese caso se muestran
 * todos, sin encabezado de grupo.
 *
 * Ese fallback es la excepción, no el camino normal. Durante un tiempo lo fue:
 * `User.squadId` no tenía ningún camino de escritura —ni el alta, ni el
 * formulario de invitación, ni el importador la tocaban— y estaba vacío para el
 * padrón entero, así que el selector listaba siempre a toda la organización y la
 * ausencia del encabezado no significaba nada. Con la columna poblada
 * (ver `docs/pertenencia-al-squad.md`) esa
 * ausencia vuelve a ser información: dice que a este squad todavía no se le
 * asignó nadie.
 */
export function splitBySquad(people: PersonRow[], squadId: string | null) {
  const members = squadId
    ? people.filter((u) => u.squadId === squadId)
    : [];
  const useSquad = members.length > 0;

  return {
    members: (useSquad ? members : people).map(asOption),
    others: useSquad
      ? people.filter((u) => u.squadId !== squadId).map(asOption)
      : [],
    /** El encabezado del grupo sólo tiene sentido si el grupo es el squad. */
    squadLabel: (name: string | null | undefined) =>
      useSquad ? (name ?? undefined) : undefined,
  };
}
