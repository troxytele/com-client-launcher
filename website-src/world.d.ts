import type { Group } from "three";
import type { SkinViewer } from "skinview3d";
export const WORLDS: [string, string][];
export function setWorldBase(b: string): void;
export function setGameTextures(load: (names: string[]) => Promise<Record<string, string>> | null): void;
export function makeWorld(id: string): Promise<{ group: Group; tick(now: number): void; dispose(): void }>;
export function worldSwitch(viewer: SkinViewer): { set(id: string): Promise<void>; tick(now: number): void; dispose(): void };
export function worldPicker(box: HTMLElement, viewer: SkinViewer): { tick(now: number): void; dispose(): void };
