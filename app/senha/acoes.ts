"use server";

import { z } from "zod";
import { origem } from "@/lib/origem";
import { type Estado, dadosDoForm, errosDeValidacao } from "@/lib/painel/estado";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const para = z.enum(["tutor", "equipe"]).catch("tutor");

export async function pedirNovaSenha(_: Estado, form: FormData): Promise<Estado> {
  const dados = z
    .object({ email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")), para })
    .safeParse(dadosDoForm(form));
  if (!dados.success) return errosDeValidacao(dados.error);
  const supabase = await createClient();
  // O modelo de e-mail do projeto (supabase/templates/recuperar-senha.html) monta o link com a Site URL e não usa este
  // endereço; ele só vale para o modelo padrão do Supabase.
  const destino = `/senha/nova?para=${dados.data.para}`;
  const { error } = await supabase.auth.resetPasswordForEmail(dados.data.email, {
    redirectTo: `${await origem()}/auth/confirmar?next=${encodeURIComponent(destino)}`,
  });
  if (error?.code === "over_email_send_rate_limit") return { ok: false, mensagem: "Já enviamos um link há pouco. Espere alguns minutos e tente de novo." };
  if (error) return { ok: false, mensagem: "Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos." };
  // A mesma resposta com ou sem conta: a tela não revela quais e-mails estão cadastrados.
  return { ok: true, mensagem: "Se houver uma conta com esse e-mail, você vai receber um link para criar a nova senha. Confira também o spam." };
}

export async function salvarNovaSenha(_: Estado, form: FormData): Promise<Estado> {
  const dados = z
    .object({
      senha: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres."),
      confirmacao: z.string(),
      para,
    })
    .refine((d) => d.senha === d.confirmacao, { path: ["confirmacao"], message: "As duas senhas precisam ser iguais." })
    .safeParse(dadosDoForm(form));
  if (!dados.success) return errosDeValidacao(dados.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: dados.data.senha });
  if (error?.code === "same_password") return { ok: false, erros: { senha: "Use uma senha diferente da anterior." } };
  if (error?.code === "weak_password") return { ok: false, erros: { senha: "Essa senha é fácil de adivinhar. Escolha outra." } };
  if (error) return { ok: false, mensagem: "O link expirou ou já foi usado. Peça um novo em “Esqueci a senha”." };
  // Senha criada por quem abriu o link do e-mail: entrar pelo código não a descarta (app/conta/acoes.ts).
  const { data: usuario } = await supabase.auth.getUser();
  if (usuario.user) await createAdminClient().auth.admin.updateUserById(usuario.user.id, { app_metadata: { senha_do_dono: true } });
  return { ok: true, destino: dados.data.para === "equipe" ? "/painel" : "/conta" };
}
