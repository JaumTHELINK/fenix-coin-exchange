import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, IdCard, Loader2, Lock, UserRound, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import CodeCard from "@/components/codes/CodeCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { formatPhone, isCpfLoginEmail, isPasswordStrong, passwordRules, validatePhone } from "@/lib/validation";

const Perfil = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ full_name: "", phone: "" });
  const [passwords, setPasswords] = useState({ current: "", next: "", confirm: "" });

  const { data: profile, isLoading, isError, refetch } = useQuery({
    queryKey: ["my-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("user_id", user!.id).single();
      if (error) throw error;
      return data;
    },
  });

  // Só recarrega o formulário quando os dados salvos mudam, para não apagar o que está sendo digitado.
  const savedName = profile?.full_name;
  const savedPhone = profile?.phone;
  useEffect(() => {
    if (savedName !== undefined) setForm({ full_name: savedName, phone: savedPhone ?? "" });
  }, [savedName, savedPhone]);

  const save = useMutation({
    mutationFn: async (values: { full_name?: string; phone?: string; show_in_ranking?: boolean }) => {
      const { data, error } = await supabase.from("profiles").update(values).eq("user_id", user!.id).select("user_id");
      if (error) throw error;
      if (!data?.length) throw new Error("Seu perfil não foi encontrado.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["ranking"] });
      toast({ title: "Perfil atualizado!" });
    },
    onError: (error: Error) => toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" }),
  });

  const changePassword = useMutation({
    mutationFn: async () => {
      // Segurança: confirma a senha atual, para que um aparelho desbloqueado não baste para trocar a senha.
      const { error: checkError } = await supabase.auth.signInWithPassword({ email: user!.email!, password: passwords.current });
      if (checkError) throw new Error(checkError.message.includes("Invalid login") ? "A senha atual está incorreta." : checkError.message);
      const { error } = await supabase.auth.updateUser({ password: passwords.next });
      if (error) throw new Error(error.message.includes("different from the old") ? "A nova senha precisa ser diferente da atual." : error.message);
    },
    onSuccess: () => {
      setPasswords({ current: "", next: "", confirm: "" });
      toast({ title: "Senha alterada!" });
    },
    onError: (error: Error) => toast({ title: "Não foi possível alterar a senha", description: error.message, variant: "destructive" }),
  });

  if (isLoading) return <p className="py-20 text-center text-sm text-muted-foreground">Carregando perfil...</p>;
  if (isError || !profile) {
    return (
      <div className="space-y-3 py-20 text-center">
        <p className="text-sm text-destructive">Não foi possível carregar seu perfil.</p>
        <Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
      </div>
    );
  }

  const nameOk = form.full_name.trim().length >= 3;
  const phoneOk = validatePhone(form.phone);
  const changed = form.full_name.trim() !== profile.full_name || form.phone !== (profile.phone ?? "");
  const canChangePassword = !!passwords.current && isPasswordStrong(passwords.next) && passwords.next === passwords.confirm;
  const realEmail = user?.email && !isCpfLoginEmail(user.email) ? user.email : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Meu Perfil</h1>
        <p className="text-sm text-muted-foreground">Seus dados, sua senha e seu código de reciclador.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="space-y-4 rounded-xl bg-card p-6 text-center shadow-card">
          <h2 className="flex items-center justify-center gap-2 font-semibold text-foreground">
            <IdCard className="h-5 w-5 text-primary" /> Meu código
          </h2>
          <CodeCard kind="recycler" code={profile.member_code} />
          <p className="text-xs text-muted-foreground">Mostre no ponto de coleta para receber seus Fênix Coins sem informar o CPF.</p>
        </section>

        <div className="space-y-6 lg:col-span-2">
          <form
            className="space-y-4 rounded-xl bg-card p-6 shadow-card"
            onSubmit={(e) => { e.preventDefault(); save.mutate({ full_name: form.full_name.trim(), phone: form.phone }); }}
          >
            <h2 className="flex items-center gap-2 font-semibold text-foreground"><UserRound className="h-5 w-5 text-primary" /> Dados pessoais</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="full_name">Nome completo</Label>
                <Input id="full_name" autoComplete="name" maxLength={120} value={form.full_name} onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Telefone</Label>
                <Input id="phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: formatPhone(e.target.value) }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cpf">CPF/CNPJ</Label>
                <Input id="cpf" value={profile.cpf || "Não informado"} disabled />
              </div>
              {realEmail && (
                <div className="space-y-2">
                  <Label htmlFor="email">E-mail de acesso</Label>
                  <Input id="email" value={realEmail} disabled />
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground">Para corrigir o CPF/CNPJ, fale com um administrador.</p>
            {changed && !nameOk && <p className="text-xs text-destructive">Informe seu nome completo.</p>}
            {changed && !phoneOk && <p className="text-xs text-destructive">Informe um telefone válido, com DDD.</p>}
            <Button type="submit" disabled={!changed || !nameOk || !phoneOk || save.isPending}>
              {save.isPending ? "Salvando..." : "Salvar dados"}
            </Button>
          </form>

          <section className="flex items-center justify-between gap-4 rounded-xl bg-card p-6 shadow-card">
            <div>
              <Label htmlFor="ranking" className="font-semibold text-foreground">Mostrar meu nome no ranking</Label>
              <p className="mt-1 text-xs text-muted-foreground">Aparece só o primeiro nome e a inicial do sobrenome. Desligado, você entra como "Reciclador".</p>
            </div>
            <Switch id="ranking" checked={profile.show_in_ranking} disabled={save.isPending} onCheckedChange={(checked) => save.mutate({ show_in_ranking: checked })} />
          </section>

          <form className="space-y-4 rounded-xl bg-card p-6 shadow-card" onSubmit={(e) => { e.preventDefault(); if (canChangePassword) changePassword.mutate(); }}>
            <h2 className="flex items-center gap-2 font-semibold text-foreground"><Lock className="h-5 w-5 text-primary" /> Alterar senha</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {([["current", "Senha atual", "current-password"], ["next", "Nova senha", "new-password"], ["confirm", "Repita a nova senha", "new-password"]] as const).map(([key, label, autoComplete]) => (
                <div key={key} className="space-y-2">
                  <Label htmlFor={`password-${key}`}>{label}</Label>
                  <Input id={`password-${key}`} type="password" autoComplete={autoComplete} value={passwords[key]} onChange={(e) => setPasswords((p) => ({ ...p, [key]: e.target.value }))} />
                </div>
              ))}
            </div>
            {passwords.next && (
              <ul className="grid gap-1 text-xs sm:grid-cols-2">
                {passwordRules.map((rule) => {
                  const ok = rule.test(passwords.next);
                  return (
                    <li key={rule.id} className={cn("flex items-center gap-1.5", ok ? "text-primary" : "text-muted-foreground")}>
                      {ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />} {rule.label}
                    </li>
                  );
                })}
              </ul>
            )}
            {passwords.confirm && passwords.next !== passwords.confirm && <p className="text-xs text-destructive">As senhas não são iguais.</p>}
            <Button type="submit" disabled={!canChangePassword || changePassword.isPending}>
              {changePassword.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Alterar senha
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Perfil;
