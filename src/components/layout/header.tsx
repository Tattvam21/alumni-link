'use client';

import { SidebarTrigger } from '@/components/ui/sidebar';
import { UserNav } from './user-nav';
import { ThemeToggle } from '../theme-toggle';

export function Header() {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b border-border/70 bg-background/80 px-4 backdrop-blur-md sm:h-16 sm:px-6">
      <SidebarTrigger className="flex" />
      <div className="hidden sm:block">
        <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">AlumniLink</p>
        <p className="text-sm font-medium text-foreground">Community Dashboard</p>
      </div>
      <div className="flex-1" />
      <ThemeToggle />
      <UserNav />
    </header>
  );
}
