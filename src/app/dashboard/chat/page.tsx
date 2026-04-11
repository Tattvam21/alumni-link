'use client';

import { Suspense, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  where,
  type Firestore,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { formatDistanceToNow } from 'date-fns';
import { Loader2, MessageSquare, Search, Send, Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { auth, db } from '@/lib/firebase';
import type { Chat, ChatMessage, User as UserProfile } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { PageHeader } from '@/components/layout/page-header';

const DEFAULT_AVATAR =
  'https://static.vecteezy.com/system/resources/previews/009/292/244/non_2x/default-avatar-icon-of-social-media-user-vector.jpg';

type ChatPerson = UserProfile & {
  chatUid?: string;
  authUid?: string;
};

type ChatWithMeta = Chat & {
  lastMessageSenderId?: string;
  unreadBy?: Record<string, number>;
  updatedAt?: Timestamp | Date | string | null;
};

type ChatListItem = {
  person: ChatPerson;
  chatId: string | null;
  lastMessage?: string;
  lastActivity?: Timestamp | Date | string | null;
  unreadCount: number;
  isConnected: boolean;
};

function formatRelativeTime(value: Timestamp | Date | string | null | undefined, addSuffix = true) {
  if (!value) return 'Just now';

  try {
    if (value instanceof Timestamp) {
      return formatDistanceToNow(value.toDate(), { addSuffix });
    }

    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return 'Just now';

    return formatDistanceToNow(date, { addSuffix });
  } catch {
    return 'Just now';
  }
}

function toMillis(value: Timestamp | Date | string | null | undefined) {
  if (!value) return 0;
  if (value instanceof Timestamp) return value.toMillis();

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 0;
  return date.getTime();
}

function buildDirectChatId(userA: string, userB: string) {
  return [userA, userB].sort().join('__');
}

function parseDirectChatId(value: string) {
  const parts = value
    .split('__')
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length !== 2) return null;
  const sorted = [...parts].sort();
  return [sorted[0], sorted[1]] as [string, string];
}

function resolveChatUid(userData: Partial<UserProfile> & { authUid?: string; id?: string }, docId: string) {
  const authUid = userData.authUid;
  if (typeof authUid === 'string' && authUid.trim()) return authUid.trim();

  // User docs are keyed by auth UID in this project, so docId is the safest fallback.
  if (typeof docId === 'string' && docId.trim()) return docId.trim();

  const embeddedId = userData.id;
  if (typeof embeddedId === 'string' && embeddedId.trim()) return embeddedId.trim();

  return '';
}

function getPersonIdentity(person: ChatPerson) {
  return (
    (person.chatUid && person.chatUid.trim()) ||
    (person.authUid && person.authUid.trim()) ||
    (person.id && person.id.trim()) ||
    ''
  );
}

function getErrorDetails(error: unknown) {
  const maybeError = error as { code?: string; message?: string };
  return {
    code: maybeError?.code,
    message: maybeError?.message,
  };
}

function personMatchesQuery(person: ChatPerson, queryText: string) {
  const fullName = `${person.firstName || ''} ${person.lastName || ''}`.toLowerCase();
  const details = `${person.position || ''} ${person.company || ''} ${person.department || ''}`.toLowerCase();
  return fullName.includes(queryText) || details.includes(queryText);
}

function sortChatItems(items: ChatListItem[]) {
  return [...items].sort((a, b) => {
    if (a.isConnected !== b.isConnected) return a.isConnected ? -1 : 1;
    if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount;
    return toMillis(b.lastActivity) - toMillis(a.lastActivity);
  });
}

async function upsertDirectChat(
  firestore: Firestore,
  currentUser: UserProfile,
  targetUser: ChatPerson
) {
  const currentAuthId = auth?.currentUser?.uid || currentUser.id;
  const targetId = getPersonIdentity(targetUser);

  if (!currentAuthId || !targetId || currentAuthId === targetId) {
    throw new Error('Invalid users for direct chat.');
  }

  const participants = [currentAuthId, targetId].sort();
  const chatId = buildDirectChatId(currentAuthId, targetId);

  await setDoc(
    doc(firestore, 'chats', chatId),
    {
      participants,
      participantDetails: {
        [currentAuthId]: {
          firstName: currentUser.firstName,
          lastName: currentUser.lastName,
          avatar: currentUser.avatar || DEFAULT_AVATAR,
        },
        [targetId]: {
          firstName: targetUser.firstName,
          lastName: targetUser.lastName,
          avatar: targetUser.avatar || DEFAULT_AVATAR,
        },
      },
      updatedAt: serverTimestamp(),
      lastActivity: serverTimestamp(),
      unreadBy: {
        [currentAuthId]: 0,
        [targetId]: 0,
      },
    },
    { merge: true }
  );

  return chatId;
}

function ChatContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();

  const chatId = searchParams.get('id');
  const targetUserId = searchParams.get('user');

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [people, setPeople] = useState<ChatPerson[]>([]);
  const [connectedChats, setConnectedChats] = useState<ChatWithMeta[]>([]);
  const [peopleSearch, setPeopleSearch] = useState('');
  const [isLoadingPeople, setIsLoadingPeople] = useState(true);
  const [isLoadingChats, setIsLoadingChats] = useState(true);
  const [isOpeningChat, setIsOpeningChat] = useState(false);

  const [currentChat, setCurrentChat] = useState<ChatWithMeta | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isDeletingChat, setIsDeletingChat] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const peopleByIdentity = useMemo(() => {
    const map = new Map<string, ChatPerson>();
    for (const person of people) {
      const identity = getPersonIdentity(person);
      if (identity) map.set(identity, person);
    }
    return map;
  }, [people]);

  const connectedChatItems = useMemo(() => {
    if (!currentUser) return [] as ChatListItem[];

    const items: ChatListItem[] = [];

    for (const chat of connectedChats) {
      const participants =
        Array.isArray(chat.participants) && chat.participants.length >= 2
          ? chat.participants
          : parseDirectChatId(chat.id) || [];

      const otherUid = participants.find((participant) => participant !== currentUser.id);
      if (!otherUid) continue;

      const personFromUsers = peopleByIdentity.get(otherUid);
      const personFromChat = chat.participantDetails?.[otherUid];

      const person: ChatPerson =
        personFromUsers ||
        ({
          id: otherUid,
          authUid: otherUid,
          chatUid: otherUid,
          firstName: personFromChat?.firstName || 'Unknown',
          lastName: personFromChat?.lastName || 'User',
          avatar: personFromChat?.avatar || DEFAULT_AVATAR,
          email: '',
          role: 'alumni',
          country: '',
          about: '',
          enrollmentNo: '',
          department: '',
        } as ChatPerson);

      const unreadRaw = chat.unreadBy?.[currentUser.id];
      const unreadCount = typeof unreadRaw === 'number' ? unreadRaw : 0;

      items.push({
        person,
        chatId: chat.id,
        lastMessage: chat.lastMessage,
        lastActivity: chat.lastActivity || chat.updatedAt,
        unreadCount,
        isConnected: true,
      });
    }

    return sortChatItems(items);
  }, [connectedChats, currentUser, peopleByIdentity]);

  const connectedByIdentity = useMemo(() => {
    const map = new Map<string, ChatListItem>();
    for (const item of connectedChatItems) {
      const identity = getPersonIdentity(item.person);
      if (identity && !map.has(identity)) map.set(identity, item);
    }
    return map;
  }, [connectedChatItems]);

  const visiblePeople = useMemo(() => {
    const queryText = peopleSearch.trim().toLowerCase();
    if (!queryText) {
      return connectedChatItems;
    }

    const results = new Map<string, ChatListItem>();

    for (const person of people) {
      if (!personMatchesQuery(person, queryText)) continue;

      const identity = getPersonIdentity(person);
      if (!identity) continue;

      const existingChat = connectedByIdentity.get(identity);
      results.set(identity, {
        person,
        chatId: existingChat?.chatId || null,
        lastMessage: existingChat?.lastMessage,
        lastActivity: existingChat?.lastActivity,
        unreadCount: existingChat?.unreadCount || 0,
        isConnected: Boolean(existingChat),
      });
    }

    return sortChatItems(Array.from(results.values()));
  }, [connectedByIdentity, connectedChatItems, people, peopleSearch]);

  const activeParticipant = useMemo(() => {
    if (!currentUser || !chatId) return null;

    const participants =
      currentChat?.participants && currentChat.participants.length >= 2
        ? currentChat.participants
        : parseDirectChatId(chatId);

    if (!participants) return null;
    const otherUid = participants.find((participant) => participant !== currentUser.id);
    if (!otherUid) return null;

    const fromChat = currentChat?.participantDetails?.[otherUid];
    if (fromChat) return fromChat;

    const fromPeople = peopleByIdentity.get(otherUid);
    if (!fromPeople) return null;

    return {
      firstName: fromPeople.firstName,
      lastName: fromPeople.lastName,
      avatar: fromPeople.avatar || DEFAULT_AVATAR,
    };
  }, [chatId, currentChat, currentUser, peopleByIdentity]);

  useEffect(() => {
    const firebaseAuth = auth;
    const firestore = db;
    if (!firebaseAuth || !firestore) return;

    const unsubscribe = onAuthStateChanged(firebaseAuth, async (authUser) => {
      if (!authUser) {
        setCurrentUser(null);
        return;
      }

      const userDoc = await getDoc(doc(firestore, 'users', authUser.uid));
      if (userDoc.exists()) {
        setCurrentUser({ ...userDoc.data(), id: authUser.uid } as UserProfile);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const firestore = db;
    if (!firestore || !currentUser) return;

    const loadPeople = async () => {
      setIsLoadingPeople(true);
      try {
        const snapshot = await getDocs(collection(firestore, 'users'));
        const allUsers = snapshot.docs.map((userDoc) => {
          const rawData = userDoc.data() as Partial<UserProfile> & { authUid?: string; id?: string };
          const chatUid = resolveChatUid(rawData, userDoc.id);

          return {
            ...rawData,
            id: userDoc.id,
            authUid: rawData.authUid,
            chatUid,
          } as ChatPerson;
        });

        setPeople(
          allUsers.filter((user) => user.role !== 'admin' && getPersonIdentity(user) !== currentUser.id)
        );
      } catch (error) {
        const { code } = getErrorDetails(error);
        toast({
          variant: 'destructive',
          title: 'Unable to Load People',
          description: code
            ? `People query blocked (${code}). Check Firestore rules.`
            : 'Please verify your Firestore rules and try again.',
        });
      } finally {
        setIsLoadingPeople(false);
      }
    };

    loadPeople();
  }, [currentUser, toast]);

  useEffect(() => {
    const firestore = db;
    if (!firestore || !currentUser) return;

    setIsLoadingChats(true);

    const chatsQuery = query(
      collection(firestore, 'chats'),
      where('participants', 'array-contains', currentUser.id)
    );

    const unsubscribe = onSnapshot(
      chatsQuery,
      (snapshot) => {
        const chats = snapshot.docs.map(
          (chatDoc) => ({ ...chatDoc.data(), id: chatDoc.id }) as ChatWithMeta
        );
        setConnectedChats(chats);
        setIsLoadingChats(false);
      },
      (error) => {
        const { code } = getErrorDetails(error);
        setIsLoadingChats(false);
        toast({
          variant: 'destructive',
          title: 'Unable to Load Conversations',
          description: code
            ? `Conversation list blocked (${code}).`
            : 'Conversation list is blocked by Firestore permissions.',
        });
      }
    );

    return () => unsubscribe();
  }, [currentUser, toast]);

  const openChatWithPerson = async (person: ChatPerson) => {
    const firestore = db;
    if (!firestore || !currentUser) return;

    const identity = getPersonIdentity(person);
    if (!identity) {
      toast({
        variant: 'destructive',
        title: 'Unable to Open Chat',
        description: 'Could not resolve a valid user identity for this profile.',
      });
      return;
    }

    const existingChat = connectedByIdentity.get(identity);
    if (existingChat?.chatId) {
      router.push(`/dashboard/chat?id=${existingChat.chatId}`);
      return;
    }

    setIsOpeningChat(true);
    try {
      const id = await upsertDirectChat(firestore, currentUser, person);
      router.push(`/dashboard/chat?id=${id}`);
    } catch (error) {
      const { code, message } = getErrorDetails(error);
      toast({
        variant: 'destructive',
        title: 'Unable to Open Chat',
        description: code
          ? `Chat creation blocked (${code}). ${message || ''}`.trim()
          : 'Chat creation was blocked by Firestore rules.',
      });
    } finally {
      setIsOpeningChat(false);
    }
  };

  useEffect(() => {
    const firestore = db;
    if (!firestore || !currentUser || !targetUserId || chatId) return;

    const targetUser = people.find(
      (person) =>
        person.id === targetUserId || person.chatUid === targetUserId || person.authUid === targetUserId
    );
    if (!targetUser) return;

    const identity = getPersonIdentity(targetUser);
    const existingChat = connectedByIdentity.get(identity);
    if (existingChat?.chatId) {
      router.replace(`/dashboard/chat?id=${existingChat.chatId}`);
      return;
    }

    openChatWithPerson(targetUser);
  }, [chatId, connectedByIdentity, currentUser, people, router, targetUserId]);

  useEffect(() => {
    const firestore = db;
    if (!firestore || !chatId) {
      setCurrentChat(null);
      setMessages([]);
      return;
    }

    setIsLoadingMessages(true);

    const chatRef = doc(firestore, 'chats', chatId);
    const messagesQuery = query(
      collection(firestore, 'chats', chatId, 'messages'),
      orderBy('timestamp', 'asc')
    );

    const unsubscribeChat = onSnapshot(
      chatRef,
      (chatDoc) => {
        if (chatDoc.exists()) {
          setCurrentChat({ ...chatDoc.data(), id: chatDoc.id } as ChatWithMeta);
        } else {
          const parsedParticipants = parseDirectChatId(chatId);
          if (parsedParticipants) {
            setCurrentChat({
              id: chatId,
              participants: parsedParticipants,
              participantDetails: {},
            } as ChatWithMeta);
          } else {
            setCurrentChat(null);
          }
        }
      },
      (error) => {
        const { code } = getErrorDetails(error);
        toast({
          variant: 'destructive',
          title: 'Unable to Open Chat',
          description: code ? `Chat read blocked (${code}).` : 'Unable to read selected chat.',
        });
      }
    );

    const unsubscribeMessages = onSnapshot(
      messagesQuery,
      (snapshot) => {
        const nextMessages = snapshot.docs.map(
          (messageDoc) => ({ ...messageDoc.data(), id: messageDoc.id }) as ChatMessage
        );
        setMessages(nextMessages);
        setIsLoadingMessages(false);
        setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      },
      (error) => {
        const { code } = getErrorDetails(error);
        setIsLoadingMessages(false);
        toast({
          variant: 'destructive',
          title: 'Unable to Load Messages',
          description: code ? `Message read blocked (${code}).` : 'Message read permission is blocked.',
        });
      }
    );

    return () => {
      unsubscribeChat();
      unsubscribeMessages();
    };
  }, [chatId, toast]);

  useEffect(() => {
    const firestore = db;
    if (!firestore || !chatId || !currentUser || !currentChat) return;

    const unreadCount = currentChat.unreadBy?.[currentUser.id] || 0;
    if (unreadCount <= 0) return;

    updateDoc(doc(firestore, 'chats', chatId), {
      [`unreadBy.${currentUser.id}`]: 0,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // Non-blocking: read reset failure should not break messaging UI.
    });
  }, [chatId, currentChat, currentUser]);

  const ensureDirectChatDocument = async (firestore: Firestore, activeChatId: string) => {
    if (!currentUser) return null as string | null;

    const participants =
      currentChat?.participants && currentChat.participants.length >= 2
        ? [...currentChat.participants].sort()
        : parseDirectChatId(activeChatId);

    if (!participants || !participants.includes(currentUser.id)) return null;

    const otherUid = participants.find((participant) => participant !== currentUser.id) || null;
    const otherPerson = otherUid ? peopleByIdentity.get(otherUid) : null;

    await setDoc(
      doc(firestore, 'chats', activeChatId),
      {
        participants,
        participantDetails: {
          [currentUser.id]: {
            firstName: currentUser.firstName,
            lastName: currentUser.lastName,
            avatar: currentUser.avatar || DEFAULT_AVATAR,
          },
          ...(otherUid
            ? {
                [otherUid]: {
                  firstName: otherPerson?.firstName || 'Unknown',
                  lastName: otherPerson?.lastName || 'User',
                  avatar: otherPerson?.avatar || DEFAULT_AVATAR,
                },
              }
            : {}),
        },
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    return otherUid;
  };

  const handleSendMessage = async (event: FormEvent) => {
    event.preventDefault();

    const firestore = db;
    if (!firestore || !chatId || !currentUser || !newMessage.trim() || isSending) return;

    const messageText = newMessage.trim();
    setIsSending(true);
    setNewMessage('');

    try {
      const otherUid = await ensureDirectChatDocument(firestore, chatId);

      await addDoc(collection(firestore, 'chats', chatId, 'messages'), {
        senderId: currentUser.id,
        text: messageText,
        timestamp: serverTimestamp(),
      });

      const chatUpdatePayload: Record<string, unknown> = {
        lastMessage: messageText,
        lastActivity: serverTimestamp(),
        lastMessageSenderId: currentUser.id,
        [`unreadBy.${currentUser.id}`]: 0,
        updatedAt: serverTimestamp(),
      };

      if (otherUid) {
        chatUpdatePayload[`unreadBy.${otherUid}`] = increment(1);
      }

      await updateDoc(doc(firestore, 'chats', chatId), chatUpdatePayload as any);
    } catch (error) {
      const { code, message } = getErrorDetails(error);
      toast({
        variant: 'destructive',
        title: 'Message Send Failed',
        description: code
          ? `Sending blocked (${code}). ${message || ''}`.trim()
          : 'Sending is blocked by Firestore rules.',
      });
      setNewMessage(messageText);
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteChat = async () => {
    const firestore = db;
    if (!firestore || !chatId || !currentUser || isDeletingChat) return;

    const isConfirmed = window.confirm(
      'Delete this chat permanently? This will remove all messages for this conversation.'
    );
    if (!isConfirmed) return;

    setIsDeletingChat(true);
    try {
      const messageCollectionRef = collection(firestore, 'chats', chatId, 'messages');
      const messageSnapshot = await getDocs(messageCollectionRef);

      const CHUNK_SIZE = 400;
      for (let i = 0; i < messageSnapshot.docs.length; i += CHUNK_SIZE) {
        const batch = writeBatch(firestore);
        const chunk = messageSnapshot.docs.slice(i, i + CHUNK_SIZE);
        chunk.forEach((messageDoc) => {
          batch.delete(messageDoc.ref);
        });
        await batch.commit();
      }

      await deleteDoc(doc(firestore, 'chats', chatId));

      toast({
        title: 'Chat Deleted',
        description: 'This conversation was deleted successfully.',
      });

      router.replace('/dashboard/chat');
      setCurrentChat(null);
      setMessages([]);
      setNewMessage('');
    } catch (error) {
      const { code, message } = getErrorDetails(error);
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: code
          ? `Could not delete chat (${code}). ${message || ''}`.trim()
          : 'Could not delete this chat.',
      });
    } finally {
      setIsDeletingChat(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="flex h-[calc(100vh-10rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-9rem)] min-h-[36rem] flex-col overflow-hidden">
      <div className="shrink-0">
        <PageHeader title="Messages" description="See your conversations, search people, and chat one-on-one." />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 lg:grid-cols-4">
        <motion.div
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          className="min-h-0 lg:col-span-1"
        >
          <Card className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border-border">
            <CardHeader className="shrink-0 border-b pb-4">
              <CardTitle className="text-lg">People</CardTitle>
              <CardDescription>
                {peopleSearch.trim()
                  ? 'Search results across directory.'
                  : 'Only your active conversations are shown.'}
              </CardDescription>
              <div className="relative mt-2">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  value={peopleSearch}
                  onChange={(event) => setPeopleSearch(event.target.value)}
                  placeholder="Search people..."
                  className="pl-9"
                />
              </div>
            </CardHeader>

            <CardContent className="min-h-0 flex-1 overflow-hidden p-0">
              <ScrollArea className="h-full">
                {isLoadingPeople || isLoadingChats ? (
                  <div className="flex items-center justify-center py-10">
                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                  </div>
                ) : visiblePeople.length === 0 ? (
                  <div className="p-6 text-center text-sm text-muted-foreground">
                    {peopleSearch.trim()
                      ? 'No people found for your search.'
                      : 'No active chats yet. Search someone to start chatting.'}
                  </div>
                ) : (
                  <div className="divide-y">
                    {visiblePeople.map((item) => {
                      const identity = getPersonIdentity(item.person);
                      if (!identity) return null;

                      const directId = buildDirectChatId(currentUser.id, identity);
                      const resolvedChatId = item.chatId || directId;
                      const isActive = chatId === resolvedChatId;

                      return (
                        <button
                          key={item.chatId || identity}
                          onClick={() => {
                            if (item.chatId) {
                              router.push(`/dashboard/chat?id=${item.chatId}`);
                            } else {
                              openChatWithPerson(item.person);
                            }
                          }}
                          disabled={isOpeningChat && !item.chatId}
                          className={cn(
                            'w-full p-3 text-left transition-colors hover:bg-secondary disabled:opacity-60',
                            isActive && 'bg-primary/10'
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9">
                              <AvatarImage src={item.person.avatar || DEFAULT_AVATAR} />
                              <AvatarFallback>
                                {item.person.firstName?.[0]}
                                {item.person.lastName?.[0]}
                              </AvatarFallback>
                            </Avatar>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <p className="truncate text-sm font-medium text-foreground">
                                  {item.person.firstName} {item.person.lastName}
                                </p>
                                {item.unreadCount > 0 && (
                                  <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                                    {item.unreadCount > 9 ? '9+' : item.unreadCount} New
                                  </span>
                                )}
                              </div>

                              <p className="truncate text-xs text-muted-foreground">
                                {item.lastMessage ||
                                  item.person.position ||
                                  item.person.department ||
                                  item.person.role}
                              </p>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="min-h-0 lg:col-span-3">
          <Card className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border-border">
            {chatId ? (
              <>
                <CardHeader className="shrink-0 border-b pb-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarImage src={activeParticipant?.avatar || DEFAULT_AVATAR} />
                        <AvatarFallback>
                          {activeParticipant?.firstName?.[0]}
                          {activeParticipant?.lastName?.[0]}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <CardTitle className="text-base">
                          {activeParticipant
                            ? `${activeParticipant.firstName} ${activeParticipant.lastName}`
                            : 'Direct Chat'}
                        </CardTitle>
                        <CardDescription>One-on-one conversation</CardDescription>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleDeleteChat}
                      disabled={isDeletingChat}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      {isDeletingChat ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                      <span className="hidden sm:inline">{isDeletingChat ? 'Deleting...' : 'Delete Chat'}</span>
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="flex min-h-0 flex-1 flex-col p-0">
                  <ScrollArea className="min-h-0 flex-1">
                    {isLoadingMessages ? (
                      <div className="flex h-full items-center justify-center">
                        <Loader2 className="h-6 w-6 animate-spin text-primary" />
                      </div>
                    ) : (
                      <div className="space-y-4 px-4 py-4">
                        {messages.map((message, index) => (
                          <motion.div
                            key={message.id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.02 }}
                            className={cn(
                              'flex',
                              message.senderId === currentUser.id ? 'justify-end' : 'justify-start'
                            )}
                          >
                            <div
                              className={cn(
                                'max-w-[75%] rounded-lg px-4 py-2',
                                message.senderId === currentUser.id
                                  ? 'bg-primary text-primary-foreground'
                                  : 'bg-secondary text-foreground'
                              )}
                            >
                              <p className="text-sm">{message.text}</p>
                              <p
                                className={cn(
                                  'mt-1 text-xs',
                                  message.senderId === currentUser.id
                                    ? 'text-primary-foreground/75'
                                    : 'text-muted-foreground'
                                )}
                              >
                                {formatRelativeTime(message.timestamp)}
                              </p>
                            </div>
                          </motion.div>
                        ))}
                        <div ref={messagesEndRef} />
                      </div>
                    )}
                  </ScrollArea>

                  <div className="border-t p-4">
                    <form onSubmit={handleSendMessage} className="flex gap-3">
                      <Input
                        type="text"
                        placeholder="Type a message..."
                        value={newMessage}
                        onChange={(event) => setNewMessage(event.target.value)}
                        className="h-10 flex-1"
                        disabled={isSending}
                      />
                      <Button type="submit" size="sm" disabled={!newMessage.trim() || isSending}>
                        {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send size={16} />}
                      </Button>
                    </form>
                  </div>
                </CardContent>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
                  <MessageSquare className="h-9 w-9 text-primary" />
                </div>
                <h3 className="mb-2 text-xl font-semibold">Start a chat</h3>
                <p className="max-w-sm text-muted-foreground">
                  Search any user to start chatting. Your recent conversations appear on the left.
                </p>
              </div>
            )}
          </Card>
        </motion.div>
      </div>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      }
    >
      <ChatContent />
    </Suspense>
  );
}
