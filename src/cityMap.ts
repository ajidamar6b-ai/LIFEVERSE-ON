import type {
  CityMapBuilding,
  CityMapData,
  CityMapPoint,
  CityMapRoad,
  CityMapWalkway,
} from './gameTypes';

const CITY_MAP_URL = '/assets/lifeverse/maps/semanggi-city.json';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPoint(value: unknown): value is CityMapPoint {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate))
  );
}

function isPath(value: unknown): value is CityMapPoint[] {
  return Array.isArray(value) && value.length >= 2 && value.every(isPoint);
}

function isRoad(value: unknown): value is CityMapRoad {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.kind === 'string' &&
    typeof value.name === 'string' &&
    typeof value.width === 'number' &&
    Number.isFinite(value.width) &&
    typeof value.layer === 'number' &&
    Number.isFinite(value.layer) &&
    typeof value.bridge === 'boolean' &&
    isPath(value.points)
  );
}

function isWalkway(value: unknown): value is CityMapWalkway {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.kind === 'string' &&
    typeof value.layer === 'number' &&
    Number.isFinite(value.layer) &&
    typeof value.bridge === 'boolean' &&
    isPath(value.points)
  );
}

function isBuilding(value: unknown): value is CityMapBuilding {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.kind === 'string' &&
    typeof value.height === 'number' &&
    Number.isFinite(value.height) &&
    typeof value.levels === 'number' &&
    Number.isFinite(value.levels) &&
    Array.isArray(value.points) &&
    value.points.length >= 4 &&
    value.points.every(isPoint)
  );
}

function isCityMap(value: unknown): value is CityMapData {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    typeof value.source === 'string' &&
    typeof value.sourceUrl === 'string' &&
    typeof value.license === 'string' &&
    Array.isArray(value.center) &&
    value.center.length === 2 &&
    value.center.every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate)) &&
    typeof value.extent === 'number' &&
    Number.isFinite(value.extent) &&
    isPoint(value.spawn) &&
    Array.isArray(value.roads) &&
    value.roads.length > 0 &&
    value.roads.every(isRoad) &&
    Array.isArray(value.walkways) &&
    value.walkways.every(isWalkway) &&
    Array.isArray(value.buildings) &&
    value.buildings.every(isBuilding)
  );
}

export async function loadCityMap(): Promise<CityMapData> {
  const response = await fetch(CITY_MAP_URL);
  if (!response.ok) {
    throw new Error(`Failed to load city map (${response.status} ${response.statusText})`);
  }

  const payload: unknown = await response.json();
  if (!isCityMap(payload)) {
    throw new Error(`Invalid city map data at ${CITY_MAP_URL}`);
  }

  return payload;
}
