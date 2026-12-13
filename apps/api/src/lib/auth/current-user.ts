import type { users } from "@/db/schema";

export type AppUser = typeof users.$inferSelect;
