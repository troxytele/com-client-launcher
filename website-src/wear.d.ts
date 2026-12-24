export const WEAR_SLOTS: string[];
export function wearer(viewer: unknown, base: string): { set(look: unknown, slim: boolean): void; reset(): void; tick(now: number): void };
export function wearOn(viewer: unknown, id: string, base: string, slim: boolean): Promise<{ tick(now: number): void; dispose(): void } | null>;
