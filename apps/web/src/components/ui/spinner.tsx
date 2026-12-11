import { cn } from "cn";
import * as React from "react";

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
