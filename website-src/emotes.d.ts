import type { PlayerObject } from "skinview3d";
export type Emote = { kind: "pose" | "keys" | "flex"; seconds: number };
export function setEmoteBase(b: string): void;
export function loadEmote(id: string): Promise<Emote>;
export function playEmote(player: PlayerObject, id: string, emote: Emote): { at(t: number): void; dispose(): void };
export function emoteYaw(id: string): number;
