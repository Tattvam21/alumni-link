'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { doc, getDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ArrowLeft,
  Github,
  GraduationCap,
  Linkedin,
  Mail,
  MapPin,
  MessageCircle,
} from 'lucide-react';
import { auth, db } from '@/lib/firebase';
import type { User as UserProfileData } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/layout/page-header';

function UserProfileSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-10 w-72" />
      <div className="rounded-lg border border-border bg-card">
        <Skeleton className="h-40 w-full" />
        <div className="p-8 space-y-6">
          <Skeleton className="h-24 w-24 rounded-full" />
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    </div>
  );
}

export default function UserProfilePage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [user, setUser] = useState<UserProfileData | null>(null);
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfileData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const defaultAvatar =
    'https://static.vecteezy.com/system/resources/previews/009/292/244/non_2x/default-avatar-icon-of-social-media-user-vector.jpg';

  useEffect(() => {
    const firestore = db;
    if (!auth || !firestore) return;

    const unsubscribe = onAuthStateChanged(auth, async (authUser) => {
      if (!authUser) {
        setCurrentUserProfile(null);
        return;
      }

      const userDoc = await getDoc(doc(firestore, 'users', authUser.uid));
      if (userDoc.exists()) {
        setCurrentUserProfile({ ...userDoc.data(), id: authUser.uid } as UserProfileData);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const firestore = db;
    if (!firestore || !id) {
      setIsLoading(false);
      return;
    }

    const fetchUser = async () => {
      setIsLoading(true);
      try {
        const userDoc = await getDoc(doc(firestore, 'users', id));
        if (userDoc.exists()) {
          setUser({ ...userDoc.data(), id } as UserProfileData);
        } else {
          setUser(null);
        }
      } catch (error) {
        console.error('Error fetching user profile:', error);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    fetchUser();
  }, [id]);

  if (isLoading) {
    return <UserProfileSkeleton />;
  }

  if (!user) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-card/50 py-12 text-center">
        <p className="text-muted-foreground">User not found.</p>
        <Button className="mt-4" variant="outline" asChild>
          <Link href="/dashboard/directory">Back to Directory</Link>
        </Button>
      </div>
    );
  }

  const isCurrentUser = currentUserProfile?.id === user.id;
  const initials = `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase();

  return (
    <div className="space-y-8">
      <PageHeader
        title={`${user.firstName} ${user.lastName}`}
        description={
          user.role === 'alumni'
            ? `${user.position || 'Alumni'} at ${user.company || 'AlumniLink Network'}`
            : `${user.major || user.department || 'Student'} • ${user.country}`
        }
        actions={
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link href="/dashboard/directory">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Link>
            </Button>
            {!isCurrentUser && (
              <Button onClick={() => router.push(`/dashboard/chat?user=${user.id}`)}>
                <MessageCircle className="mr-2 h-4 w-4" />
                Connect
              </Button>
            )}
          </div>
        }
      />

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="overflow-hidden rounded-lg border border-border bg-card"
      >
        <div className="h-32 bg-gradient-to-r from-primary to-accent" />

        <div className="relative z-10 -mt-12 p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
            <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-xl border-4 border-card bg-gradient-to-br from-primary to-accent text-3xl font-semibold text-white">
              {user.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatar || defaultAvatar}
                  alt={`${user.firstName} ${user.lastName}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            <div className="min-w-0 flex-1 sm:pt-3">
              <h2 className="text-3xl font-bold leading-tight text-foreground">
                {user.firstName} {user.lastName}
              </h2>
              <p className="mt-1 truncate text-primary">
                {user.role === 'alumni'
                  ? `${user.position || 'Alumni'} at ${user.company || 'AlumniLink Network'}`
                  : `${user.major || user.department || 'Student'} (${user.department})`}
              </p>
              <p className="mt-1 truncate text-sm text-muted-foreground">{user.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 mt-8">
            <div>
              <p className="text-2xl font-bold text-foreground">{user.role === 'alumni' ? 'Alumni' : 'Student'}</p>
              <p className="text-sm text-muted-foreground">Role</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{user.country || 'N/A'}</p>
              <p className="text-sm text-muted-foreground">Location</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{user.graduationYear || '—'}</p>
              <p className="text-sm text-muted-foreground">Graduation</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{user.department || '—'}</p>
              <p className="text-sm text-muted-foreground">Department</p>
            </div>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-2 rounded-lg border border-border bg-card p-6"
        >
          <h3 className="mb-3 text-lg font-bold text-foreground">About</h3>
          <p className="text-muted-foreground">
            {user.about || 'No bio added yet.'}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-lg border border-border bg-card p-6"
        >
          <h3 className="mb-4 text-lg font-bold text-foreground">Contact</h3>
          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-2 text-muted-foreground">
              <Mail className="mt-0.5 h-4 w-4 text-primary" />
              <a href={`mailto:${user.email}`} className="hover:underline break-all">
                {user.email}
              </a>
            </div>
            <div className="flex items-start gap-2 text-muted-foreground">
              <MapPin className="mt-0.5 h-4 w-4 text-primary" />
              <span>{user.country || 'Location not set'}</span>
            </div>
            {user.graduationYear && (
              <div className="flex items-start gap-2 text-muted-foreground">
                <GraduationCap className="mt-0.5 h-4 w-4 text-primary" />
                <span>{user.graduationYear}</span>
              </div>
            )}
          </div>

          <div className="mt-6 flex gap-2">
            {user.linkedin && (
              <Button variant="outline" size="icon" asChild>
                <a href={user.linkedin} target="_blank" rel="noreferrer" aria-label="LinkedIn">
                  <Linkedin className="h-4 w-4" />
                </a>
              </Button>
            )}
            {user.github && (
              <Button variant="outline" size="icon" asChild>
                <a href={user.github} target="_blank" rel="noreferrer" aria-label="GitHub">
                  <Github className="h-4 w-4" />
                </a>
              </Button>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
