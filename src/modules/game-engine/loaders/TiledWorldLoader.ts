import { tiledMapSchema, type TiledMapDefinition } from "../schemas";

export async function loadAndValidateTiledMap(
  mapPath: string
): Promise<TiledMapDefinition> {
  const response = await fetch(mapPath, { cache: "force-cache" });
  if (!response.ok) {
    throw new Error(`Unable to load Tiled map at ${mapPath}`);
  }

  const rawJson: unknown = await response.json();
  const parsed = tiledMapSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new Error("Invalid Tiled Map Editor JSON format.");
  }

  return parsed.data;
}
