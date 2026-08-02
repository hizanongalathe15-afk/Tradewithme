import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabaseClient';
import type { User } from './types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setLoading(false);
      return;
    }
    let mounted = true;

    const getSession = async () => {
      const { data } = await client.auth.getSession();
      if (mounted) {
        const sessionUser = data.session?.user ?? null;
        setUser(
          sessionUser
            ? { id: sessionUser.id, email: sessionUser.email, created_at: sessionUser.created_at }
            : null
        );
        setLoading(false);
      }
    };

    getSession();

    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        const sessionUser = session?.user ?? null;
        setUser(
          sessionUser
            ? { id: sessionUser.id, email: sessionUser.email, created_at: sessionUser.created_at }
            : null
        );
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

