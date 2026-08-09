import { z } from "zod";

import { catalogueQuerySchema } from "@/features/catalogue-provider/provider.schemas";
import { slugSchema } from "@/features/manga/schema";

export const catalogueListInputSchema = catalogueQuerySchema;
export const catalogueSlugInputSchema = z.object({ slug: slugSchema }).strict();
export const catalogueLiveSearchInputSchema = z
  .object({
    query: z.string().trim().max(200),
    limit: z.number().int().min(1).max(8).default(6),
  })
  .strict();
export const catalogueRelatedInputSchema = z
  .object({
    slug: slugSchema,
    limit: z.number().int().min(1).max(12).default(4),
  })
  .strict();
