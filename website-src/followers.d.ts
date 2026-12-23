import type * as THREE from "three";
export function loadFollower(id: string, base: string): Promise<{ group: THREE.Group; tick(now: number): void; dispose(): void } | null>;
