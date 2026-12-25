import { OrnamentDivider } from "@/components/shared/ornament-divider";
import { cardVariants } from "@/components/ui/card";
import { cn } from "@/lib/utils";

import { FEDERATION_GUILDS } from "../lib/guild-info";

/** Ties the section to its heading, so the region carries a name. */
const GUILDS_HEADING_ID = "hai-bang-tieu-de";

/**
 * The federation's two guilds, side by side and deliberately identical in shape: neither is the
 * "main" one on a public page. Each is an `<article>` wearing the card styles.
 * @returns The two-guild block
 */
export function FederationGuilds() {
  return (
    <section aria-labelledby={GUILDS_HEADING_ID} className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h2
          id={GUILDS_HEADING_ID}
          className="font-heading text-3xl font-semibold tracking-tight"
        >
          Hai bang hội, một mái nhà
        </h2>
        <OrnamentDivider stroke="brush" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {FEDERATION_GUILDS.map((guild) => (
          <article
            key={guild.name}
            data-slot="card"
            data-variant="default"
            className={cn(
              cardVariants(),
              "gap-3 border-t-2 border-t-jade/60 p-6 sm:p-8"
            )}
          >
            <h3 className="font-heading text-2xl font-semibold tracking-tight">
              {guild.name}
            </h3>
            <p className="max-w-md text-sm text-pretty text-muted-foreground">
              {guild.body}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
