/*
 * Three recorded changes to the registry's own file (#273):
 *
 * - the glyph is a Phosphor literal class compiled at build time
 *   (`docs/adr/0009-phosphor-icons-through-iconify.md`). The registry imports
 *   `Loader2Icon` from `lucide-react`, which is not a dependency here, and the
 *   other generated files that arrived with one replaced it the same way. It is a
 *   `<span>` carrying the icon mask rather than an `<svg>`, because this site's
 *   icons are CSS masks compiled from literal class names.
 * - the spin is opt-in motion (`motion-safe:animate-spin`). The registry's own
 *   class always spins; `apps/web/docs/design/motion.md` puts every transition and
 *   animation under `prefers-reduced-motion: no-preference`, so a visitor who asked
 *   for less motion gets a still glyph. This one follows the design doc rather than
 *   deviating from it: the sentence beside the spinner is what says the wait is
 *   happening, so a still glyph loses no claim.
 * - it carries no accessible name, and that is the deviation with a reason. The
 *   registry labels it "Loading", which is neither this site's language nor the
 *   sentence the state actually says; a spinner that announces itself beside a live
 *   status sentence reads the same thing twice. Every call site marks the glyph
 *   decorative and lets the sentence speak, so a built-in name would be dead
 *   markup wherever this component is used.
 *
 * `data-slot="spinner"` is the anchor every Primitive carries, so the component
 * keeps a name of its own across a regeneration.
 */

import { cn } from "cn";
import * as React from "react";

/**
 * A wait, drawn as the site's own spinner (#273).
 *
 * The three changes above are why this file is not the registry's: the icon and the
 * motion are site rules, and the missing name is the one recorded exception. The
 * glyph is `aria-hidden` at the call site because the state's live region already
 * says what is happening.
 */
function Spinner({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "icon icon-[ph--spinner-bold] inline-block size-4 motion-safe:animate-spin",
        className,
      )}
      data-slot="spinner"
      {...props}
    />
  );
}

export { Spinner };
