'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Search } from 'lucide-react';
import { collection, getDocs } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import type { User } from '@/lib/types';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/layout/page-header';
import { StaggerContainer } from '@/components/animations/stagger-container';
import { ProfileCard } from '@/components/cards/profile-card';

type RoleFilter = 'all' | 'student' | 'alumni';

function DirectorySkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
      {[...Array(6)].map((_, i) => (
        <div key={i} className="rounded-lg border border-border bg-card p-6">
          <Skeleton className="mx-auto mb-4 h-16 w-16 rounded-full" />
          <Skeleton className="mb-2 h-5 w-3/5 mx-auto" />
          <Skeleton className="mb-2 h-4 w-1/2 mx-auto" />
          <Skeleton className="mb-5 h-16 w-full" />
          <div className="flex gap-2">
            <Skeleton className="h-9 flex-1" />
            <Skeleton className="h-9 flex-1" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function DirectoryPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState<RoleFilter>('all');
  const [selectedCountry, setSelectedCountry] = useState('all');
  const [users, setUsers] = useState<User[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const defaultAvatar =
    'https://static.vecteezy.com/system/resources/previews/009/292/244/non_2x/default-avatar-icon-of-social-media-user-vector.jpg';

  useEffect(() => {
    if (!auth) return;

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUserId(user?.uid ?? null);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const fetchUsers = async () => {
      if (!db) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const snapshot = await getDocs(collection(db, 'users'));
        const allUsers = snapshot.docs.map((document) => ({
          ...document.data(),
          id: document.id,
        })) as User[];

        const visibleUsers = allUsers.filter(
          (user) => user.id !== currentUserId && user.role !== 'admin'
        );

        setUsers(visibleUsers);
      } catch (error) {
        console.error('Error fetching users:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchUsers();
  }, [currentUserId]);

  const countries = useMemo(
    () => ['all', ...new Set(users.map((user) => user.country).filter(Boolean))],
    [users]
  );

  const filteredUsers = users.filter((user) => {
    const matchesSearch = [
      user.firstName,
      user.lastName,
      user.position,
      user.company,
      user.department,
      user.country,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(searchQuery.toLowerCase());

    const matchesRole = selectedRole === 'all' || user.role === selectedRole;
    const matchesCountry = selectedCountry === 'all' || user.country === selectedCountry;

    return matchesSearch && matchesRole && matchesCountry;
  });

  return (
    <div className="space-y-8">
      <PageHeader
        title="Alumni Directory"
        description="Search and connect with students and alumni across the network."
      />

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-4"
      >
        <div className="relative">
          <Search className="absolute left-3 top-3 text-muted-foreground" size={18} />
          <input
            type="text"
            placeholder="Search by name, title, company, or country..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="w-full rounded-lg border border-border bg-background py-2.5 pl-10 pr-4 text-foreground placeholder:text-muted-foreground"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          {(['all', 'alumni', 'student'] as const).map((role) => (
            <Button
              key={role}
              variant={selectedRole === role ? 'default' : 'outline'}
              onClick={() => setSelectedRole(role)}
              size="sm"
              className="capitalize"
            >
              {role === 'all' ? 'All Members' : role}
            </Button>
          ))}
          <Select value={selectedCountry} onValueChange={setSelectedCountry}>
            <SelectTrigger className="w-full sm:w-[220px]">
              <SelectValue placeholder="Filter country" />
            </SelectTrigger>
            <SelectContent>
              {countries.map((country, index) => (
                <SelectItem key={`${country}-${index}`} value={country || 'unspecified'}>
                  {country === 'all' ? 'All Countries' : country}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </motion.div>

      {isLoading ? (
        <DirectorySkeleton />
      ) : (
        <>
          <StaggerContainer className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredUsers.map((user) => {
              const displayName = `${user.firstName} ${user.lastName}`;
              const title =
                user.role === 'alumni'
                  ? user.position || 'Alumni'
                  : user.major
                    ? `${user.major} Student`
                    : 'Student';
              const company =
                user.role === 'alumni'
                  ? user.company || user.department || 'Alumni Network'
                  : user.department || 'University';
              const skills = [user.department, user.major, user.company, user.position].filter(
                Boolean
              ) as string[];

              return (
                <motion.div
                  key={user.id}
                  variants={{ hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0 } }}
                >
                  <ProfileCard
                    id={user.id}
                    name={displayName}
                    title={title}
                    company={company}
                    avatar={user.avatar || defaultAvatar}
                    bio={user.about || 'Open to networking and mentoring within AlumniLink.'}
                    skills={skills.length ? skills : ['AlumniLink']}
                    onConnect={() => router.push(`/dashboard/chat?user=${user.id}`)}
                  />
                </motion.div>
              );
            })}
          </StaggerContainer>

          {!filteredUsers.length && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="rounded-lg border border-dashed border-border bg-card/40 py-12 text-center"
            >
              <p className="text-muted-foreground">No members found matching your filters.</p>
            </motion.div>
          )}
        </>
      )}
    </div>
  );
}
