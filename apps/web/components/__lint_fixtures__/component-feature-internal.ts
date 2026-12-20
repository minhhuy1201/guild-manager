// Lint fixture for __tests__/lint-rules.test.ts: code outside features/ reaching into a feature's
// internal file. Never imported by app code.
import { DISCORD_COLUMN } from "@/features/members/lib/columns";

export const fixture = DISCORD_COLUMN;
