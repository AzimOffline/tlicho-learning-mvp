import * as React from "react";

import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex select-none items-center justify-center whitespace-nowrap rounded-2xl text-sm font-bold tracking-[-0.005em] ring-offset-background transition-[transform,background-color,box-shadow,border-color] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none motion-reduce:active:scale-100",
  {
    variants: {
      variant: {
        default:
          "border border-slate-200 bg-white text-slate-700 shadow-card hover:bg-slate-50",

        // custom
        locked:
          "border-b-4 border-neutral-300 bg-neutral-200 text-neutral-500 hover:bg-neutral-200/90 active:border-b-0",

        primary:
          "border-b-[3px] border-sky-900/40 bg-gradient-to-b from-sky-500 to-sky-700 text-white shadow-[0_10px_24px_-12px_rgb(3_105_161/0.9)] shadow-inner-top hover:from-sky-500 hover:to-sky-600 active:border-b-0",
        primaryOutline:
          "border border-sky-200 bg-white text-sky-700 shadow-card hover:border-sky-300 hover:bg-sky-50",

        secondary:
          "border-b-[3px] border-teal-800/40 bg-gradient-to-b from-teal-400 to-teal-600 text-white shadow-[0_10px_24px_-12px_rgb(13_148_136/0.9)] hover:to-teal-500 active:border-b-0",
        secondaryOutline:
          "border border-teal-200 bg-white text-teal-700 shadow-card hover:bg-teal-50",

        danger:
          "border-b-[3px] border-rose-800/40 bg-gradient-to-b from-rose-400 to-rose-600 text-white shadow-[0_10px_24px_-12px_rgb(225_29_72/0.8)] hover:to-rose-500 active:border-b-0",
        dangerOutline:
          "border border-rose-200 bg-white text-rose-600 shadow-card hover:bg-rose-50",

        super:
          "border-b-[3px] border-indigo-800/40 bg-gradient-to-b from-violet-500 to-indigo-600 text-white shadow-[0_10px_24px_-12px_rgb(79_70_229/0.8)] hover:to-indigo-500 active:border-b-0",
        superOutline:
          "border border-indigo-200 bg-white text-indigo-600 shadow-card hover:bg-indigo-50",

        ghost:
          "border-0 border-transparent bg-transparent text-slate-500 hover:bg-slate-900/5",

        sidebar:
          "border border-transparent bg-transparent text-slate-500 hover:bg-slate-900/[0.04] hover:text-slate-700",
        sidebarOutline:
          "border border-sky-100 bg-gradient-to-r from-sky-50 to-teal-50 text-sky-800 shadow-card",
      },
      size: {
        default: "h-11 px-4 py-2",
        sm: "h-9 px-3",
        lg: "h-[3.25rem] px-8 text-base",
        icon: "h-10 w-10",

        // custom
        rounded: "rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
