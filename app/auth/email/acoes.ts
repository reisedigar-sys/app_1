"use server";

import { z } from "zod";
import { origem } from "@/lib/origem";
import { type Estado, dadosDoForm, errosDeValidacao } from "@/lib/painel/estado";
import { createClient } from "@/lib/supabase/server";

/**
 * Pede a troca do e-mail de acesso. O Supabase só troca depois da confirmação por link: no hospedado, com a
 * "troca segura" ligada (padrão), um link vai para o e-mail atual e outro para o novo, e os dois precisam ser abertos.
 * Os links voltam para /auth/confirmar e terminam em /auth/email (supabase/templates/trocar-email.html).
 */
export async function trocarEmail(_: Estado, form: FormData): Promise<Estado> {
  const dados = z
    .object({ email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")) })
    .safeParse(dadosDoForm(form));
  if (!dados.success) return errosDeValidacao(dados.error);
  const novo = dados.data.email;
  const supabase = await createClient();
  const { data: atual } = await supabase.auth.getUser();
  if (!atual.user) return { ok: false, mensagem: "Sua sessão expirou. Entre de novo para trocar o e-mail." };
  if (novo === atual.user.email?.toLowerCase()) return { ok: false, erros: { email: "Esse já é o e-mail da sua conta." }, valores: { email: novo } };

  // O modelo do projeto monta o link com a Site URL; este endereço só vale com o modelo padrão do Supabase.
  const { error } = await supabase.auth.updateUser({ email: novo }, { emailRedirectTo: `${await origem()}/auth/confirmar?next=/auth/email` });
  if (error?.code === "email_exists")
    return { ok: false, erros: { email: "Esse e-mail já é usado por outra conta." }, valores: { email: novo } };
  if (error?.code === "over_email_send_rate_limit")
    return { ok: false, mensagem: "Já enviamos um link há pouco. Espere alguns minutos e tente de novo.", valores: { email: novo } };
  if (error?.code === "email_address_invalid")
    return { ok: false, erros: { email: "Não conseguimos enviar para esse e-mail. Confira o endereço." }, valores: { email: novo } };
  if (error) return { ok: false, mensagem: "Não foi possível pedir a troca agora. Tente de novo em alguns minutos.", valores: { email: novo } };
  return {
    ok: true,
    mensagem: `Enviamos um link de confirmação para ${novo} e outro para ${atual.user.email}. Abra os dois (confira o spam). Até lá, continue entrando com o e-mail atual.`,
  };
}
