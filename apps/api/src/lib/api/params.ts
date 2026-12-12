import { z } from "zod";
import { ValidationError } from "@/lib/api/errors";

const uuidSchema = z.string().uuid();

/** Validates a `:id` route parameter before querying Postgres `uuid` columns. */
export function parseUuidParam(value: string, label = "ID"): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new ValidationError(`Invalid ${label}.`);
  }
  return parsed.data;
}
