import { z } from "zod";

export const selectCharacterSchema = z.object({
  characterId: z.string().min(1, "Select a valid character."),
});

export type SelectCharacterInput = z.infer<typeof selectCharacterSchema>;
