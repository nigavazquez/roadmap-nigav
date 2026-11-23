export interface SquadFormValues {
  name: string;
  tribes: string[];
  isActive: boolean;
  capacityModel: string;
  wipLimit: string;
}

export function emptySquadFormValues(): SquadFormValues {
  return { name: "", tribes: [], isActive: true, capacityModel: "HOURS", wipLimit: "3" };
}

type SquadRecord = {
  name: string;
  tribes: string[];
  isActive: boolean;
  capacityModel: string;
  wipLimit: number;
};

export function toSquadFormValues(s: SquadRecord): SquadFormValues {
  return {
    name: s.name,
    tribes: s.tribes,
    isActive: s.isActive,
    capacityModel: s.capacityModel,
    wipLimit: String(s.wipLimit),
  };
}
