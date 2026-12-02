import type { AnimationClip, Object3D, Texture, Vector3 } from 'three';

export interface PlayerInput {
  x: number;
  z: number;
  running: boolean;
  jump: boolean;
  brake: boolean;
  interact: boolean;
}

export type NpcRole = 'vendor' | 'courier' | 'mechanic' | 'student' | 'guard' | 'worker';
export type PromptKind = 'npc' | 'vehicle' | 'building' | 'exitVehicle' | 'exitBuilding';

export interface PlayerStatus {
  stamina: number;
  moving: boolean;
  running: boolean;
  inVehicle: boolean;
  speed: number;
  position: { x: number; z: number };
  prompt: PromptKind | null;
  promptName: string | null;
  dialogueRole: NpcRole | null;
  dialogueName: string | null;
  buildingName: string | null;
  assetError: string | null;
  assetLoading: boolean;
}

export interface BuildingDoor {
  name: string;
  position: Vector3;
}

export interface PbrTextureSet {
  color: Texture;
  normal: Texture;
  roughness: Texture;
}

export interface GameAssets {
  character: Object3D;
  characterAnimations: AnimationClip[];
  glbModels: Record<string, Object3D>;
  sky: Texture;
  asphalt: PbrTextureSet;
  pavement: PbrTextureSet;
  grass: PbrTextureSet;
  plaster: PbrTextureSet;
  brick: PbrTextureSet;
  chair: Object3D;
  sofa: Object3D;
}
