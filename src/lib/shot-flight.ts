export type FlightReading = {
  carryYd: number | null;
  apexFt: number | null;
};

export type FlightProfile = {
  club: string;
  carryYd: number;
  apexFt: number;
};

export function flightProfile(shot: FlightReading, club: string): FlightProfile | null {
  const { carryYd, apexFt } = shot;
  if (
    carryYd === null ||
    !Number.isFinite(carryYd) ||
    carryYd <= 0 ||
    apexFt === null ||
    !Number.isFinite(apexFt) ||
    apexFt <= 0
  )
    return null;
  return { carryYd, apexFt, club };
}

/** Keep the first shot in a tie, matching the order in the session. */
export function longestCarry<T extends Pick<FlightReading, "carryYd">>(shots: readonly T[]) {
  let best: T | undefined;
  let maximum = 0;
  for (const shot of shots) {
    if (shot.carryYd !== null && Number.isFinite(shot.carryYd) && shot.carryYd > maximum) {
      maximum = shot.carryYd;
      best = shot;
    }
  }
  return best;
}

// Side elevation in a 320 by 108 viewport. Both axes have independent,
// labelled scales. A quadratic arc reaches the reported apex at its midpoint.
// No samples are inferred for spin, launch angle, flight time or dispersion.
export function flightGeometry({ carryYd, apexFt }: FlightProfile) {
  const horizontal = 50 * Math.ceil(carryYd / 50);
  const vertical = 25 * Math.ceil(apexFt / 25);
  const landing = 10 + 300 * (carryYd / horizontal);
  const height = 83 * (apexFt / vertical);
  const centre = (10 + landing) / 2;
  return {
    landing,
    centre,
    apex: 96 - height,
    path: `M10 96 Q${centre} ${96 - 2 * height} ${landing} 96`,
  };
}
