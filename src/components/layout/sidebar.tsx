'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { User as UserProfile } from '@/lib/types';
import {
  Sidebar,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  LayoutDashboard,
  Newspaper,
  CalendarDays,
  Briefcase,
  Users,
  MessagesSquare,
  MessageCircle,
  LogOut,
  Link2,
  HeartHandshake,
  Share2,
  PanelLeftClose,
} from 'lucide-react';

const menuItems = [
  {
    href: '/dashboard',
    icon: LayoutDashboard,
    label: 'Dashboard',
    roles: ['student', 'alumni', 'admin'],
  },
  {
    href: '/dashboard/posts',
    icon: Share2,
    label: 'Posts',
    roles: ['student', 'alumni', 'admin'],
  },
  {
    href: '/dashboard/news',
    icon: Newspaper,
    label: 'News',
    roles: ['student', 'alumni', 'admin'],
  },
  {
    href: '/dashboard/events',
    icon: CalendarDays,
    label: 'Events',
    roles: ['student', 'alumni', 'admin'],
  },
  {
    href: '/dashboard/jobs',
    icon: Briefcase,
    label: 'Jobs',
    roles: ['student', 'alumni', 'admin'],
  },
  {
    href: '/dashboard/directory',
    icon: Users,
    label: 'Directory',
    roles: ['student', 'alumni', 'admin'],
  },
  {
    href: '/dashboard/forum',
    icon: MessagesSquare,
    label: 'Forum',
    roles: ['student', 'alumni', 'admin'],
  },
  {
    href: '/dashboard/chat',
    icon: MessageCircle,
    label: 'Chat',
    roles: ['student', 'alumni', 'admin'],
  },
  {
    href: '/dashboard/donations',
    icon: HeartHandshake,
    label: 'Donations',
    roles: ['alumni', 'admin'],
  },
];

export function AppSidebar() {
  const pathname = usePathname();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const router = useRouter();
  const { isMobile, toggleCollapsed } = useSidebar();

  useEffect(() => {
    if (!auth) return;

    let isMounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!isMounted) return;

      if (user) {
        try {
          if (!db) {
            throw new Error("Firestore is not initialized.");
          }
          const userDocRef = doc(db, 'users', user.uid);
          const userDoc = await getDoc(userDocRef);
          if (isMounted) {
            if (userDoc.exists()) {
              setUserProfile({ ...userDoc.data(), id: user.uid } as UserProfile);
            } else {
              console.warn(`User with UID ${user.uid} authenticated but no profile found in Firestore. Signing out.`);
              if (auth) {
                await signOut(auth);
              }
              router.push('/login');
            }
          }
        } catch (error) {
          console.error("Error fetching user profile. Signing out.", error);
          if (isMounted) {
            try {
              if (auth) {
                await signOut(auth);
              }
            } catch (e) {
              console.error("Nested sign out failed", e);
            }
            router.push('/login');
          }
        }
      } else {
        if (isMounted) {
          setUserProfile(null);
          router.push('/login');
        }
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [router]);

  const handleLogout = async () => {
    if (!auth) return;
    try {
      await signOut(auth);
      router.push('/login');
    } catch (error) {
      console.error('Error signing out: ', error);
    }
  };

  const visibleMenuItems = menuItems.filter(
    (item) => !item.roles || (userProfile && item.roles.includes(userProfile.role))
  );

  return (
    <Sidebar className="shadow-[8px_0_28px_rgba(2,8,23,0.08)]">
      <SidebarHeader className="border-b border-sidebar-border/70 px-3">
        <div className="flex h-full items-center gap-2">
          <Link
            href="/dashboard"
            className="flex h-full flex-1 items-center gap-3 pl-2 text-sidebar-foreground/90 hover:text-sidebar-foreground"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <Link2 className="h-4 w-4 flex-shrink-0 transition-all" />
            </span>
            <span className="whitespace-nowrap text-base font-semibold">AlumniLink</span>
          </Link>
          {!isMobile && (
            <button
              type="button"
              onClick={toggleCollapsed}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-sidebar-border/70 text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              title="Hide navbar"
              aria-label="Hide navbar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>
      </SidebarHeader>
      <SidebarMenu className="flex-1 px-3 py-4">
        {visibleMenuItems.map((item) => (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton
              isActive={pathname === item.href}
              className="w-full justify-between rounded-lg px-3 py-2.5"
              onClick={() => router.push(item.href)}
            >
              <span>{item.label}</span>
              <item.icon />
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
      <SidebarFooter className="border-t border-sidebar-border/70 px-3 py-3">
        <SidebarMenuItem>
          <SidebarMenuButton
            onClick={handleLogout}
            className="w-full justify-between rounded-lg px-3 py-2.5"
          >
            <span>Logout</span>
            <LogOut />
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarFooter>
    </Sidebar>
  );
}
