import type * as THREE from "three";
export function loadPet(id: string, base: string, left: boolean): Promise<{ group: THREE.Group; parts: Record<string, THREE.Object3D>; tick(now: number): void; setColor(c: number): void; dispose(): void } | null>;
export function setMiniSkin(canvas: HTMLCanvasElement | null, slim: boolean): void;
export function miniSkin(): [HTMLCanvasElement | null, boolean];
