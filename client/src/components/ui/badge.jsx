import * as React from "react";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 select-none",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground shadow hover:bg-primary/80",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive:
          "border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20",
        outline: "text-foreground",
        success:
          "border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20",
        warning:
          "border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20",
        info:
          "border-blue-500/30 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function Badge({ className, variant, color, ...props }) {
  // Support legacy color prop (green, red, yellow, orange, blue, gray)
  let resolvedVariant = variant;
  if (!resolvedVariant && color) {
    const colorMap = {
      green: "success",
      red: "destructive",
      yellow: "warning",
      orange: "warning",
      blue: "info",
      gray: "secondary",
    };
    resolvedVariant = colorMap[color] || "secondary";
  }

  return (
    <div className={cn(badgeVariants({ variant: resolvedVariant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
