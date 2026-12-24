import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAdmin: boolean;
  isLojista: boolean;
  isOperador: boolean;
  isColetor: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  isAdmin: false,
  isLojista: false,
  isOperador: false,
  isColetor: false,
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLojista, setIsLojista] = useState(false);
  const [isOperador, setIsOperador] = useState(false);
  const [isColetor, setIsColetor] = useState(false);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (!session?.user) {
        setIsAdmin(false);
        setIsLojista(false);
        setIsOperador(false);
        setIsColetor(false);
        setLoading(false);
      } else {
        // Defer role check to avoid Supabase deadlock
        setTimeout(() => checkRoles(session.user.id), 0);
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        checkRoles(session.user.id);
      } else {
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const checkRoles = async (userId: string) => {
    const [{ data }, { data: points }, { data: collector }] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabase.from("collection_point_operators").select("collection_point_id").eq("user_id", userId).limit(1),
      supabase.from("mobile_collectors").select("active").eq("user_id", userId).maybeSingle(),
    ]);
    const roles = (data ?? []).map((r) => r.role);
    setIsAdmin(roles.includes("admin"));
    setIsLojista(roles.includes("lojista"));
    setIsOperador(!!points?.length);
    setIsColetor(!!collector?.active);
    setLoading(false);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setIsAdmin(false);
    setIsLojista(false);
    setIsOperador(false);
    setIsColetor(false);
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, isAdmin, isLojista, isOperador, isColetor, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};
