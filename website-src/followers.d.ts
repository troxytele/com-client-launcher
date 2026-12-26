import type * as THREE from "three";
export function loadFollower(id: string, base: string): Promise<{ group: THREE.Group; parts: Record<string, THREE.Object3D>; tick(now: number): void; dispose(): void } | null>;
