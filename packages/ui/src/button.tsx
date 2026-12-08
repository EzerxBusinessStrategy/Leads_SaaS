import { Slot } from "@radix-ui/react-slot";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./utils";

export type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  asChild?: boolean;
};

export function Button({ asChild = false, className = "", ...props }: ButtonProps) {
  const Component = asChild ? Slot : "button";

  return (
    <Component
      className={cn(
        "inline-flex min-h-10 items-center justify-center rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-ink)] shadow-sm outline-offset-2 transition-[background-color,border-color,box-shadow,transform] duration-150 hover:shadow-md active:translate-y-px focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}
