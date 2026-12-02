import { z } from "zod";

export const tiledTileLayerSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  type: z.literal("tilelayer"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  data: z.array(z.number().int().nonnegative()),
});

export const tiledObjectLayerSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  type: z.literal("objectgroup"),
  objects: z.array(
    z.object({
      id: z.number().int(),
      name: z.string(),
      type: z.string(),
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number(),
    })
  ),
});

export const tiledMapSchema = z.object({
  type: z.literal("map"),
  orientation: z.literal("orthogonal"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  tilewidth: z.number().int().positive(),
  tileheight: z.number().int().positive(),
  layers: z.array(z.union([tiledTileLayerSchema, tiledObjectLayerSchema])),
});

export type TiledMapDefinition = z.infer<typeof tiledMapSchema>;
