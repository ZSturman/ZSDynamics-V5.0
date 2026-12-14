"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ThemeToggle } from "@/components/global-ui/theme-toggle";
import { cn } from "@/lib/utils";

const PRIMARY_NAV = [
  { label: "Work", href: "/projects", paths: ["/projects", "/explore", "/lab"] },
  { label: "Software", href: "/software", paths: ["/software", "/apps"] },
  { label: "About", href: "/about", paths: ["/about", "/experience", "/resume"] },
  { label: "Writing", href: "/articles", paths: ["/articles", "/work-logs"] },
  { label: "Contact", href: "/contact", paths: ["/contact"] },
] as const;

export function SiteNav({ productPaths }: { productPaths: string[] }) {
  const pathname = usePathname() || "/";

  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-5 sm:grid-cols-[1fr_auto_auto]">
      <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className="inline-flex min-h-11 w-fit items-center text-base font-semibold tracking-tight">
        Zachary Sturman
      </Link>
      <nav aria-label="Primary" data-testid="site-nav" className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto">
        <ul className="flex flex-wrap items-center gap-x-5 text-sm sm:gap-x-7">
          {PRIMARY_NAV.map(({ href, label, paths }) => {
            const group = href === "/projects" ? [...paths, ...productPaths] : paths;
            const active = group.some((path) => pathname === path || pathname.startsWith(`${path}/`));
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? (pathname === href ? "page" : "location") : undefined}
                  data-testid={href === "/contact" ? "portfolio-header-contact-link" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center underline-offset-6 hover:text-foreground hover:underline",
                    active ? "font-medium text-foreground underline decoration-link" : "text-muted-foreground"
                  )}
                >
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="col-start-2 row-start-1 justify-self-end sm:col-start-auto sm:row-start-auto">
        <ThemeToggle />
      </div>
    </div>
  );
}
