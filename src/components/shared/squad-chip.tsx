import { Badge } from "@/components/ui/badge";

/**
 * Chip del alcance activo. Sin squad elegido muestra la tribu, que es el
 * límite real; sin tribu, que se ve todo.
 */
export function SquadChip({
  squad,
  tribe = null,
}: {
  squad: { name: string; tribes: string[] } | null;
  tribe?: string | null;
}) {
  if (!squad)
    return <Badge tone="neutral">{tribe ? `Tribe ${tribe}` : "All tribes"}</Badge>;
  const label =
    squad.tribes.length > 0
      ? `${squad.name} · ${squad.tribes.join(", ")}`
      : squad.name;
  return <Badge tone="info">{label}</Badge>;
}
