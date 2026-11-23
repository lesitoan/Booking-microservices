"use client";
import Link from "next/link";
import * as Popover from "@radix-ui/react-popover";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
export function MobileNavigation({
  links,
}: {
  links: readonly { href: string; label: string }[];
}) {
  return (
    <div className="lg:hidden">
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button size="icon" aria-label="Mở điều hướng">
            <Menu aria-hidden />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="end"
            sideOffset={14}
            className="z-50 w-[calc(100vw-32px)] max-w-sm rounded-xl border border-border-strong bg-surface p-2 shadow-lg"
          >
            <nav
              aria-label="Điều hướng trên điện thoại"
              className="flex flex-col"
            >
              {links.map((link) => (
                <Popover.Close key={link.href} asChild>
                  <Link
                    href={link.href}
                    className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-primary-light hover:text-primary"
                  >
                    {link.label}
                  </Link>
                </Popover.Close>
              ))}
            </nav>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
