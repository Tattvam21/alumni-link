'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  Briefcase,
  Building,
  Check,
  ChevronsUpDown,
  Edit,
  Github,
  GraduationCap,
  Linkedin,
  Loader2,
  Mail,
  MapPin,
  Save,
  User as UserIcon,
} from 'lucide-react';
import { auth, db, storage } from '@/lib/firebase';
import { countries } from '@/lib/countries';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { PageHeader } from '@/components/layout/page-header';
import { HoverLift } from '@/components/animations/hover-lift';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';

const profileSchema = z.object({
  firstName: z.string().min(1, 'First name is required.'),
  lastName: z.string().min(1, 'Last name is required.'),
  country: z.string().min(1, 'Country is required.'),
  about: z.string().min(1, 'About section cannot be empty.'),
  linkedin: z.string().url({ message: 'Please enter a valid URL.' }).or(z.literal('')),
  github: z.string().url({ message: 'Please enter a valid URL.' }).or(z.literal('')),
  position: z.string().optional(),
  company: z.string().optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

interface UserProfileData extends ProfileFormValues {
  email: string;
  role: 'student' | 'alumni' | 'admin';
  avatar?: string;
  enrollmentNo: string;
  department: string;
  major?: string;
  graduationYear?: number;
}

function ProfileSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-10 w-64" />
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <Skeleton className="h-32 w-full" />
        <div className="p-8 -mt-16 space-y-6">
          <Skeleton className="h-28 w-28 rounded-xl" />
          <Skeleton className="h-8 w-60" />
          <Skeleton className="h-5 w-80" />
        </div>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const { toast } = useToast();

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [countryPopoverOpen, setCountryPopoverOpen] = useState(false);
  const [newAvatarFile, setNewAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const formId = 'profile-edit-form';
  const defaultAvatar =
    'https://static.vecteezy.com/system/resources/previews/009/292/244/non_2x/default-avatar-icon-of-social-media-user-vector.jpg';

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      country: '',
      about: '',
      linkedin: '',
      github: '',
      position: '',
      company: '',
    },
  });

  useEffect(() => {
    const firestore = db;
    if (!auth || !firestore) return;

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        router.push('/login');
        setIsLoading(false);
        return;
      }

      setUser(currentUser);

      const userDoc = await getDoc(doc(firestore, 'users', currentUser.uid));
      if (!userDoc.exists()) {
        router.push('/login');
        setIsLoading(false);
        return;
      }

      const userData = userDoc.data() as UserProfileData;
      setProfile(userData);
      form.reset(userData);
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [form, router]);

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files?.[0]) return;

    const file = event.target.files[0];

    if (file.size > 2 * 1024 * 1024) {
      toast({
        variant: 'destructive',
        title: 'File Too Large',
        description: 'Please select an image smaller than 2MB.',
      });
      return;
    }

    setNewAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleCancel = () => {
    if (profile) {
      form.reset(profile);
    }
    setIsEditing(false);
    setAvatarPreview(null);
    setNewAvatarFile(null);
  };

  async function onSubmit(values: ProfileFormValues) {
    const firestore = db;
    if (!user || !firestore || !storage) return;

    setIsSaving(true);
    try {
      const dataToUpdate: { [key: string]: any } = { ...values };

      if (newAvatarFile) {
        const avatarRef = ref(storage, `avatars/${user.uid}`);
        const snapshot = await uploadBytes(avatarRef, newAvatarFile);
        dataToUpdate.avatar = await getDownloadURL(snapshot.ref);
      }

      await updateDoc(doc(firestore, 'users', user.uid), dataToUpdate);

      const updatedProfile = { ...(profile as UserProfileData), ...dataToUpdate } as UserProfileData;
      setProfile(updatedProfile);
      setIsEditing(false);
      setAvatarPreview(null);
      setNewAvatarFile(null);

      toast({
        title: 'Profile Updated',
        description: 'Your profile changes were saved successfully.',
      });
    } catch (error) {
      console.error('Error updating profile:', error);
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: 'Could not save your profile changes.',
      });
    } finally {
      setIsSaving(false);
    }
  }

  const skills = useMemo(() => {
    if (!profile) return [];

    return [
      profile.department,
      profile.major,
      profile.position,
      profile.company,
      profile.role === 'alumni' ? 'Mentorship' : 'Networking',
    ].filter(Boolean) as string[];
  }, [profile]);

  if (isLoading) {
    return <ProfileSkeleton />;
  }

  if (!profile) {
    return null;
  }

  const initials = `${profile.firstName?.[0] || ''}${profile.lastName?.[0] || ''}`.toUpperCase();
  const completion = Math.min(
    100,
    Math.round(
      ([
        profile.firstName,
        profile.lastName,
        profile.about,
        profile.country,
        profile.avatar,
        profile.linkedin,
        profile.github,
      ].filter(Boolean).length /
        7) *
        100
    )
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="Your Profile"
        description="Manage your professional profile and community presence."
        actions={
          isEditing ? (
            <>
              <Button type="submit" form={formId} disabled={isSaving} className="flex items-center gap-2">
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Profile
              </Button>
              <Button variant="outline" onClick={handleCancel} disabled={isSaving}>
                Cancel
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              className="flex items-center gap-2"
              onClick={() => {
                form.reset(profile);
                setIsEditing(true);
              }}
            >
              <Edit className="h-4 w-4" />
              Edit Profile
            </Button>
          )
        }
      />

      <Form {...form}>
        <form id={formId} onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="overflow-hidden rounded-lg border border-border bg-card"
          >
            <div className="h-32 bg-gradient-to-r from-primary to-accent" />

            <div className="relative z-10 -mt-16 p-8">
              <div className="mb-6 flex flex-col gap-6 sm:flex-row sm:items-end">
                <div className="relative">
                  <Avatar className="h-32 w-32 rounded-xl border-4 border-card">
                    <AvatarImage
                      src={avatarPreview || profile.avatar || defaultAvatar}
                      alt={`${profile.firstName} ${profile.lastName}`}
                    />
                    <AvatarFallback className="rounded-xl bg-gradient-to-br from-primary to-accent text-4xl text-white">
                      {initials || <UserIcon className="h-8 w-8" />}
                    </AvatarFallback>
                  </Avatar>

                  {isEditing && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png, image/jpeg, image/gif"
                        className="hidden"
                        onChange={handleAvatarChange}
                      />
                      <Button
                        type="button"
                        size="icon"
                        className="absolute bottom-2 right-2 h-9 w-9 rounded-full"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isSaving}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </div>

                <div className="flex-1">
                  {isEditing ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <FormField
                        control={form.control}
                        name="firstName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>First Name</FormLabel>
                            <FormControl>
                              <Input {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="lastName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Last Name</FormLabel>
                            <FormControl>
                              <Input {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  ) : (
                    <>
                      <h2 className="text-3xl font-bold text-foreground">
                        {profile.firstName} {profile.lastName}
                      </h2>
                      <p className="text-primary mt-1">
                        {profile.role === 'alumni'
                          ? `${profile.position || 'Alumni'} at ${profile.company || 'AlumniLink Network'}`
                          : `${profile.major || profile.department || 'Student'} • ${profile.department}`}
                      </p>
                      <p className="text-sm text-muted-foreground mt-1">{profile.email}</p>
                    </>
                  )}
                </div>
              </div>

              {!isEditing && (
                <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
                  <div>
                    <p className="text-2xl font-bold text-foreground">{completion}%</p>
                    <p className="text-sm text-muted-foreground">Profile Completion</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-foreground">{profile.role}</p>
                    <p className="text-sm text-muted-foreground">Role</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-foreground">{profile.graduationYear || '—'}</p>
                    <p className="text-sm text-muted-foreground">Graduation</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-foreground">{profile.department || '—'}</p>
                    <p className="text-sm text-muted-foreground">Department</p>
                  </div>
                </div>
              )}
            </div>
          </motion.div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="space-y-8 lg:col-span-2">
              <HoverLift>
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-lg border border-border bg-card p-6"
                >
                  <h3 className="mb-4 text-lg font-bold text-foreground">About</h3>
                  {isEditing ? (
                    <FormField
                      control={form.control}
                      name="about"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <Textarea {...field} rows={5} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  ) : (
                    <p className="text-muted-foreground">{profile.about}</p>
                  )}
                </motion.div>
              </HoverLift>

              <HoverLift>
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-lg border border-border bg-card p-6"
                >
                  <h3 className="mb-4 text-lg font-bold text-foreground">Contact Information</h3>

                  <div className="space-y-5">
                    <div className="flex items-start gap-3">
                      <Mail className="mt-1 h-4 w-4 text-primary" />
                      <div>
                        <p className="text-sm text-muted-foreground">Email</p>
                        <p className="text-foreground break-all">{profile.email}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <MapPin className="mt-1 h-4 w-4 text-primary" />
                      <div className="flex-1">
                        <p className="text-sm text-muted-foreground">Country</p>
                        {isEditing ? (
                          <FormField
                            control={form.control}
                            name="country"
                            render={({ field }) => (
                              <FormItem className="mt-1">
                                <Popover open={countryPopoverOpen} onOpenChange={setCountryPopoverOpen}>
                                  <PopoverTrigger asChild>
                                    <FormControl>
                                      <Button
                                        variant="outline"
                                        role="combobox"
                                        className={cn(
                                          'w-full justify-between',
                                          !field.value && 'text-muted-foreground'
                                        )}
                                      >
                                        {field.value || 'Select country'}
                                        <ChevronsUpDown className="ml-2 h-4 w-4 opacity-50" />
                                      </Button>
                                    </FormControl>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command>
                                      <CommandInput placeholder="Search country..." />
                                      <CommandEmpty>No country found.</CommandEmpty>
                                      <CommandGroup>
                                        <ScrollArea className="h-72">
                                          {countries.map((country) => (
                                            <CommandItem
                                              key={country.value}
                                              value={country.label}
                                              onSelect={() => {
                                                form.setValue('country', country.label, {
                                                  shouldDirty: true,
                                                  shouldValidate: true,
                                                });
                                                setCountryPopoverOpen(false);
                                              }}
                                            >
                                              <Check
                                                className={cn(
                                                  'mr-2 h-4 w-4',
                                                  country.label === field.value
                                                    ? 'opacity-100'
                                                    : 'opacity-0'
                                                )}
                                              />
                                              {country.label}
                                            </CommandItem>
                                          ))}
                                        </ScrollArea>
                                      </CommandGroup>
                                    </Command>
                                  </PopoverContent>
                                </Popover>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        ) : (
                          <p className="text-foreground">{profile.country || 'Not specified'}</p>
                        )}
                      </div>
                    </div>

                    {profile.role === 'alumni' && (
                      <>
                        <div className="flex items-start gap-3">
                          <Briefcase className="mt-1 h-4 w-4 text-primary" />
                          <div className="flex-1">
                            <p className="text-sm text-muted-foreground">Position</p>
                            {isEditing ? (
                              <FormField
                                control={form.control}
                                name="position"
                                render={({ field }) => (
                                  <FormItem className="mt-1">
                                    <FormControl>
                                      <Input {...field} placeholder="e.g. Software Engineer" />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            ) : (
                              <p className="text-foreground">{profile.position || 'Not specified'}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-start gap-3">
                          <Building className="mt-1 h-4 w-4 text-primary" />
                          <div className="flex-1">
                            <p className="text-sm text-muted-foreground">Company</p>
                            {isEditing ? (
                              <FormField
                                control={form.control}
                                name="company"
                                render={({ field }) => (
                                  <FormItem className="mt-1">
                                    <FormControl>
                                      <Input {...field} placeholder="e.g. Acme Corp" />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            ) : (
                              <p className="text-foreground">{profile.company || 'Not specified'}</p>
                            )}
                          </div>
                        </div>
                      </>
                    )}

                    <div className="flex items-start gap-3">
                      <Linkedin className="mt-1 h-4 w-4 text-primary" />
                      <div className="flex-1">
                        <p className="text-sm text-muted-foreground">LinkedIn</p>
                        {isEditing ? (
                          <FormField
                            control={form.control}
                            name="linkedin"
                            render={({ field }) => (
                              <FormItem className="mt-1">
                                <FormControl>
                                  <Input {...field} placeholder="https://linkedin.com/in/..." />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        ) : profile.linkedin ? (
                          <a
                            href={profile.linkedin}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary hover:underline break-all"
                          >
                            {profile.linkedin}
                          </a>
                        ) : (
                          <p className="text-foreground">Not specified</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Github className="mt-1 h-4 w-4 text-primary" />
                      <div className="flex-1">
                        <p className="text-sm text-muted-foreground">GitHub</p>
                        {isEditing ? (
                          <FormField
                            control={form.control}
                            name="github"
                            render={({ field }) => (
                              <FormItem className="mt-1">
                                <FormControl>
                                  <Input {...field} placeholder="https://github.com/..." />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        ) : profile.github ? (
                          <a
                            href={profile.github}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary hover:underline break-all"
                          >
                            {profile.github}
                          </a>
                        ) : (
                          <p className="text-foreground">Not specified</p>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              </HoverLift>
            </div>

            <div className="space-y-8">
              <HoverLift>
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-lg border border-border bg-card p-6"
                >
                  <h3 className="mb-4 font-bold text-foreground">Skills & Focus</h3>
                  <div className="flex flex-wrap gap-2">
                    {skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary"
                      >
                        {skill}
                      </span>
                    ))}
                    {!skills.length && (
                      <p className="text-sm text-muted-foreground">Add profile details to show skill tags.</p>
                    )}
                  </div>
                </motion.div>
              </HoverLift>

              <HoverLift>
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-lg border border-border bg-card p-6"
                >
                  <h3 className="mb-4 font-bold text-foreground">Academic Snapshot</h3>
                  <div className="space-y-3 text-sm text-muted-foreground">
                    <div className="flex items-start gap-2">
                      <GraduationCap className="mt-0.5 h-4 w-4 text-primary" />
                      <span>
                        {profile.graduationYear
                          ? `Graduation Year: ${profile.graduationYear}`
                          : 'Graduation year not set'}
                      </span>
                    </div>
                    <div className="flex items-start gap-2">
                      <Building className="mt-0.5 h-4 w-4 text-primary" />
                      <span>Department: {profile.department || 'Not set'}</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <UserIcon className="mt-0.5 h-4 w-4 text-primary" />
                      <span>Enrollment: {profile.enrollmentNo || 'Not set'}</span>
                    </div>
                  </div>
                </motion.div>
              </HoverLift>
            </div>
          </div>
        </form>
      </Form>
    </div>
  );
}
