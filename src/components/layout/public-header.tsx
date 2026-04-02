'use client';

import Link from 'next/link';
import Image from 'next/image';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { ChevronDown } from 'lucide-react';
import { AuthRedirect } from '@/components/auth/auth-redirect';
import { ThemeToggle } from '../theme-toggle';

const NavLink = ({ redirectUrl, children }: { redirectUrl: string, children: React.ReactNode }) => (
    <AuthRedirect redirectUrl={redirectUrl} className="text-sm font-semibold uppercase tracking-wider text-primary-foreground transition-colors hover:text-white/80">
        {children}
    </AuthRedirect>
);

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 backdrop-blur-md">
      {/* Top bar */}
      <div className="bg-transparent">
        <div className="container flex h-16 items-center justify-between px-4 lg:px-6">
          <Link href="/" className="flex items-center gap-3 text-foreground">
            <Image
              src="https://i.ibb.co/nMdDdh3q/logo.png"
              alt="C.K Pithawalla College Logo"
              width={52}
              height={52}
              className="h-11 w-11 shrink-0 rounded-lg border border-border/70 bg-white p-1"
            />
            <span className="hidden text-base font-semibold tracking-tight sm:block">
            C.K Pithawalla College of Engineering & Technology
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Button asChild className="rounded-full px-5">
              <Link href="/login">SIGN UP / LOGIN</Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <nav className="hidden w-full border-t border-border/60 bg-gradient-to-r from-primary/95 via-primary to-primary/85 md:flex">
        <div className="container flex h-12 items-center justify-center gap-6 px-4 lg:px-8">
            <Link href="/" className="text-sm font-semibold uppercase tracking-wider text-primary-foreground transition-colors hover:text-white/80">Home</Link>
            
            <Link href="/#events" className="text-sm font-semibold uppercase tracking-wider text-primary-foreground transition-colors hover:text-white/80">Events</Link>
            <Link href="/#news" className="text-sm font-semibold uppercase tracking-wider text-primary-foreground transition-colors hover:text-white/80">News</Link>
            
            <NavLink redirectUrl="/dashboard/directory">Alumni</NavLink>

            <Link href="/#jobs" className="text-sm font-semibold uppercase tracking-wider text-primary-foreground transition-colors hover:text-white/80">Jobs</Link>
            
            <Link href="/#about" className="text-sm font-semibold uppercase tracking-wider text-primary-foreground transition-colors hover:text-white/80">About</Link>
        </div>
      </nav>
    </header>
  );
}
