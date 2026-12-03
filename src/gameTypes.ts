import type { AnimationClip, Object3D, Texture, Vector3 } from 'three';

export interface PlayerInput {
  x: number;
  z: number;
  running: boolean;
  jump: boolean;
  brake: boolean;
  interact: boolean;
  aim: boolean;
  fire: boolean;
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
  weaponReady: boolean;
  aiming: boolean;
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

export type CityMapPoint = [number, number];

export interface CityMapRoad {
  id: string;
  kind: string;
  name: string;
  width: number;
  layer: number;
  bridge: boolean;
  points: CityMapPoint[];
}

export interface CityMapWalkway {
  id: string;
  kind: string;
  layer: number;
  bridge: boolean;
  points: CityMapPoint[];
}

export interface CityMapBuilding {
  id: string;
  kind: string;
  height: number;
  levels: number;
  points: CityMapPoint[];
}

export interface CityMapData {
  name: string;
  source: string;
  sourceUrl: string;
  license: string;
  center: [number, number];
  extent: number;
  spawn: CityMapPoint;
  roads: CityMapRoad[];
  walkways: CityMapWalkway[];
  buildings: CityMapBuilding[];
}

export interface GameAssets {
  character: Object3D;
  characterAnimations: AnimationClip[];
  glbModels: Record<string, Object3D>;
  cityMap: CityMapData;
  sky: Texture;
  asphalt: PbrTextureSet;
  pavement: PbrTextureSet;
  grass: PbrTextureSet;
  chair: Object3D;
  sofa: Object3D;
}
