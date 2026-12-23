export const WEAR_SLOTS: string[];
export function wearer(viewer: unknown, base: string): { set(look: unknown, slim: boolean): void; reset(): void; tick(now: number): void };
