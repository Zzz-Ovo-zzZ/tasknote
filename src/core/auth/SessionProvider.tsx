import type { Session, User } from '@supabase/supabase-js';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import { isSupabaseConfigured, supabase } from '@/core/supabase';

type SignInResult = { error?: string };

type SessionContextValue = {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

function mapAuthError(message: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes('invalid login credentials')) return '邮箱或密码错误。';
  if (normalized.includes('email not confirmed')) return '邮箱尚未确认，请先在 Supabase 中确认该账号。';
  if (normalized.includes('invalid email')) return '邮箱格式不正确。';
  if (normalized.includes('rate limit') || normalized.includes('too many')) {
    return '尝试次数过多，请稍后再试。';
  }
  return `登录失败：${message}`;
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return;
    }

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        setIsLoading(false);
      })
      .catch(() => {
        if (active) setIsLoading(false);
      });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setIsLoading(false);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const signIn = useMemo(
    () =>
      async (email: string, password: string): Promise<SignInResult> => {
        if (!supabase) {
          return { error: '尚未配置 Supabase，请先按页面提示填写 .env.local。' };
        }
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) return { error: mapAuthError(error.message) };
        setSession(data.session);
        return {};
      },
    []
  );

  const signOut = useMemo(
    () =>
      async () => {
        if (!supabase) return;
        await supabase.auth.signOut();
        setSession(null);
      },
    []
  );

  const value = useMemo<SessionContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isLoading,
      isConfigured: isSupabaseConfigured,
      signIn,
      signOut,
    }),
    [session, isLoading, signIn, signOut]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error('useSession 必须在 SessionProvider 内使用');
  }
  return value;
}
