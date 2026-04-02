'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { MessageCircle } from 'lucide-react';
import { HoverLift } from '@/components/animations/hover-lift';
import { Button } from '@/components/ui/button';

interface ProfileCardProps {
  id: string;
  name: string;
  title: string;
  company: string;
  avatar?: string;
  bio: string;
  skills: string[];
  onConnect?: () => void;
}

export function ProfileCard({
  id,
  name,
  title,
  company,
  avatar,
  bio,
  skills,
  onConnect,
}: ProfileCardProps) {
  return (
    <HoverLift>
      <motion.div className="flex h-full flex-col rounded-lg border border-border bg-card p-6 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-accent text-xl font-semibold text-white">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt={name} className="h-full w-full rounded-full object-cover" />
          ) : (
            name.charAt(0)
          )}
        </div>

        <h3 className="mb-1 text-lg font-semibold text-foreground">{name}</h3>
        <p className="mb-1 text-sm font-medium text-primary">{title}</p>
        <p className="mb-3 text-xs text-muted-foreground">{company}</p>

        <p className="mb-4 flex-1 text-sm text-muted-foreground">{bio}</p>

        <div className="mb-4 flex flex-wrap justify-center gap-2">
          {skills.slice(0, 3).map((skill) => (
            <span key={skill} className="rounded bg-secondary px-2 py-1 text-xs text-foreground">
              {skill}
            </span>
          ))}
        </div>

        <div className="mt-auto flex gap-2">
          <Button asChild variant="outline" size="sm" className="flex-1">
            <Link href={`/dashboard/directory/${id}`}>View</Link>
          </Button>
          <Button
            onClick={onConnect}
            variant="outline"
            size="sm"
            className="flex flex-1 items-center justify-center gap-2"
          >
            <MessageCircle size={16} />
            Connect
          </Button>
        </div>
      </motion.div>
    </HoverLift>
  );
}
