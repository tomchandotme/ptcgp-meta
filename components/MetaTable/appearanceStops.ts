export const APPEARANCE_STOPS = [
  0, 1, 2, 5, 10, 15, 20, 25, 30, 40, 50,
] as const;

export type AppearanceStop = (typeof APPEARANCE_STOPS)[number];

export const DEFAULT_MIN_APPEARANCE: AppearanceStop = 10;

const STOP_SET: ReadonlySet<number> = new Set(APPEARANCE_STOPS);

export function snapToAppearanceStop(value: number): AppearanceStop {
  if (!Number.isFinite(value)) return DEFAULT_MIN_APPEARANCE;
  if (STOP_SET.has(value)) return value as AppearanceStop;

  let nearest: AppearanceStop = APPEARANCE_STOPS[0];
  let best = Number.POSITIVE_INFINITY;
  for (const stop of APPEARANCE_STOPS) {
    const distance = Math.abs(stop - value);
    if (distance < best) {
      best = distance;
      nearest = stop;
    }
  }
  return nearest;
}

export function appearanceStopIndex(value: number): number {
  return APPEARANCE_STOPS.indexOf(snapToAppearanceStop(value));
}

export function appearanceValueText(value: number): string {
  const snapped = snapToAppearanceStop(value);
  if (snapped === 0) return "no minimum";
  if (snapped === 1) return "1 appearance";
  return `${snapped} appearances`;
}

export function appearanceHelpText(value: number): string {
  const snapped = snapToAppearanceStop(value);
  if (snapped === 0) {
    return "Every listed deck, including one-offs.";
  }
  return `Hide decks with fewer than ${snapped} appearances.`;
}
