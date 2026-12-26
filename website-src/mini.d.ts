import type * as THREE from "three";
export function dressMini(parts: Record<string, THREE.Object3D>, look: object, capes: string | null, wings: string | null): { tick(now: number): void; dispose(): void };
export function miniKey(look: object | null | undefined): string;
