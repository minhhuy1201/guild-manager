import { ScrollReveal } from "@/components/shared/scroll-reveal";

import { FederationGuilds } from "./federation-guilds";
import { GuildPillars } from "./guild-pillars";
import { JoinSteps } from "./join-steps";
import { LandingHero } from "./landing-hero";

interface LandingScreenProps {
  /** Whether the visitor already has a session */
  isSignedIn: boolean;
}

/**
 * The federation's public page, four blocks deep: what the federation is, its two guilds, how to
 * join. The one login button lives in the hero.
 *
 * A fragment rather than a wrapper: each block has to be a direct child of the layout's `<main>`,
 * either to inherit the staggered `page-enter` defined in `globals.css` - the hero does - or,
 * below it, to take that place through its `ScrollReveal`. Wrapping them all in a `<div>` would
 * animate the whole page as one lump.
 *
 * Only the hero is on screen when the page loads, so only the hero arrives with the page. The
 * blocks under it wait for the fold and play the same entrance as they are scrolled to.
 * @param isSignedIn - Whether the visitor already has a session
 * @returns The blocks of the landing page
 */
export function LandingScreen({ isSignedIn }: LandingScreenProps) {
  return (
    <>
      <LandingHero isSignedIn={isSignedIn} />
      <ScrollReveal>
        <GuildPillars />
      </ScrollReveal>
      <ScrollReveal>
        <FederationGuilds />
      </ScrollReveal>
      <ScrollReveal>
        <JoinSteps />
      </ScrollReveal>
    </>
  );
}
