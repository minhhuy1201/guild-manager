import "server-only";

/**
 * The **server** entry point of the guilds feature: what writes the active Guild cookie. Split from
 * `./index.ts` because it uses `next/headers`.
 */
export { setActiveGuild } from "./api/set-active-guild";
