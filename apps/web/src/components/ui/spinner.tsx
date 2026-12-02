import { cn } from "cn";
import * as React from "react";

/**
 * A wait, drawn as the site's own spinner (#273).
 *
 * Generated through the wrapper the root `AGENTS.md` names, then changed in two
 * places, and both changes are site rules rather than registry preferences:
 *
 * - the glyph is a Phosphor literal class compiled at build time
 *   (`docs/adr/0009-phosphor-icons-through-iconify.md`). The registry imports
 *   `Loader2Icon` from `lucide-react`, which is not a dependency here, and the
 *   other generated files that arrived with one replaced it the same way.
 * - the spin is opt-in motion (`motion-safe:animate-spin`). The registry's own
 *   class always spins, and `apps/web/docs/design/motion.md` leaves everything
 *   still for a visitor who asked for less motion; the sentence beside the
 *   spinner is what says the wait is happening, so a still glyph loses no claim.
 *
 * It carries no accessible name on purpose. The registry labels it "Loading",
 * which is neither this site's language nor the sentence the state actually says;
 * a spinner that announces itself beside a live status sentence reads the same
 * thing twice, so the call site marks the glyph decorative and lets the sentence
 * speak.
 */
function Spinner({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "icon icon-[ph--spinner-bold] inline-block size-4 motion-safe:animate-spin",
        className,
      )}
      {...props}
    />
  );
}

export { Spinner };
