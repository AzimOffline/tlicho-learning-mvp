"use client";

import {
  BarChart3,
  BookOpen,
  Library,
  Dumbbell,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const items = [
  { label: "Learn", href: "/learn", icon: BookOpen },
  { label: "Practice", href: "/practice", icon: Dumbbell },
  { label: "Words", href: "/words", icon: Library },
  { label: "Progress", href: "/progress", icon: BarChart3 },
  { label: "Profile", href: "/profile", icon: UserRound },
];

export const MobileBottomNav = () => {
  const pathname = usePathname();

  return (
    <nav className="glass bottom-safe fixed inset-x-3 z-50 mx-auto grid h-[4.25rem] max-w-md grid-cols-5 rounded-[1.75rem] border !bg-white/90 p-1.5 shadow-[0_18px_40px_-16px_rgb(6_42_77/0.35)] sm:h-[4.75rem] lg:hidden">
      {items.map(({ label, href, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 rounded-[1.25rem] text-[10px] font-semibold text-slate-400 transition-colors duration-200 sm:gap-1 sm:text-xs",
              active &&
                "bg-gradient-to-b from-sky-50 to-teal-50 font-bold text-sky-700 shadow-inner-top ring-1 ring-sky-100"
            )}
          >
            <Icon
              className={cn("h-5 w-5 sm:h-6 sm:w-6", active && "stroke-[2.5]")}
            />
            {label}
          </Link>
        );
      })}
    </nav>
  );
};
