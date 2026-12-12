"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { caminhoSeguro, comVoltar } from "@/lib/conta/voltar";
import { mensagemDeErro } from "@/lib/painel/erros";
import { type Estado, dadosDoForm, errosDeValidacao } from "@/lib/painel/estado";
import { telefoneParaE164 } from "@/lib/painel/formatos";
import { mensagemDeLogin } from "@/lib/conta/erro-login";
import { lojaPorSlug } from "@/lib/loja-publica";
import { origem } from "@/lib/origem";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const credenciais = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")),
  senha: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres."),
});

export async function entrarTutor(_: Estado, form: FormData): Promise<Estado> {
  const dados = credenciais.safeParse(dadosDoForm(form));
  if (!dados.success) return errosDeValidacao(dados.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: dados.data.email, password: dados.data.senha });
  if (error) return { ok: false, mensagem: mensagemDeLogin(error) };
  // Carga completa: telas visitadas antes do login (que mandavam para o login) não podem ser reaproveitadas.
  return { ok: true, destino: caminhoSeguro(form.get("voltar")) };
}

export async function cadastrarTutor(_: Estado, form: FormData): Promise<Estado> {
  const dados = credenciais.safeParse(dadosDoForm(form));
  if (!dados.success) return errosDeValidacao(dados.error);
  const supabase = await createClient();
  const voltar = caminhoSeguro(form.get("voltar"));
  // O link de confirmação abre a sessão em /auth/confirmar e segue para a tela de onde a pessoa veio (ex.: a loja).
  const { data, error } = await supabase.auth.signUp({
    email: dados.data.email,
    password: dados.data.senha,
    options: { emailRedirectTo: `${await origem()}/auth/confirmar?cadastro=tutor&next=${encodeURIComponent(voltar)}` },
  });
  if (error) {
    if (error.code === "user_already_exists") return { ok: false, mensagem: "Já existe uma conta com esse e-mail. Entre com ela." };
    return { ok: false, mensagem: "Não foi possível criar a conta. Tente de novo." };
  }
  if (!data.session)
    return { ok: true, mensagem: `Conta criada. Enviamos um link para ${dados.data.email}: abra o link neste celular e você volta direto para a loja.` };
  return { ok: true, destino: comVoltar("/conta/perfil", voltar) };
}

const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido."));

/**
 * Entrar ou criar conta sem senha: o Supabase manda um código por e-mail (conta nova recebe o modelo "Confirm signup",
 * conta existente o "Magic link"; os dois mostram o código). O link do e-mail, se houver, volta para a mesma tela.
 */
export async function enviarCodigo(_: Estado, form: FormData): Promise<Estado> {
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return { ok: false, erros: { email: email.error.issues[0].message }, valores: { email: String(form.get("email") ?? "") } };
  const voltar = caminhoSeguro(form.get("voltar"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { shouldCreateUser: true, emailRedirectTo: `${await origem()}/auth/confirmar?cadastro=tutor&next=${encodeURIComponent(voltar)}` },
  });
  if (error) {
    const limite = error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit" || error.status === 429;
    return {
      ok: false,
      mensagem: limite ? "Muitos códigos pedidos. Espere um minuto e tente de novo." : "Não foi possível enviar o código. Tente de novo.",
      valores: { email: email.data },
    };
  }
  return { ok: true, mensagem: `Enviamos um código para ${email.data}. Veja também a caixa de spam.`, valores: { email: email.data } };
}

export async function entrarComCodigo(_: Estado, form: FormData): Promise<Estado> {
  const dados = z
    .object({ email: emailSchema, codigo: z.string().transform((v) => v.replace(/\D/g, "")).pipe(z.string().regex(/^\d{6,10}$/, "Digite o código que chegou no e-mail.")) })
    .safeParse(dadosDoForm(form));
  if (!dados.success) return { ...errosDeValidacao(dados.error), valores: { email: String(form.get("email") ?? "") } };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email: dados.data.email, token: dados.data.codigo, type: "email" });
  if (error || !data.user) {
    const expirado = error?.code === "otp_expired";
    return {
      ok: false,
      erros: { codigo: expirado ? "Código vencido ou já usado. Peça um novo." : "Código incorreto. Confira e tente de novo." },
      valores: { email: dados.data.email },
    };
  }
  if (!(await descartarSenhaDeTerceiro(supabase, data.user))) {
    await supabase.auth.signOut({ scope: "local" });
    return { ok: false, mensagem: "Não foi possível entrar agora. Tente de novo em instantes.", valores: { email: dados.data.email } };
  }
  return { ok: true, destino: caminhoSeguro(form.get("voltar")) };
}

/**
 * Uma conta pode ter sido criada antes, por outra pessoa, com este e-mail e uma senha que ela conhece. Quem acabou de
 * provar pelo código que é dono do e-mail não pode ficar numa conta cuja senha um terceiro sabe: a senha vira uma
 * aleatória e as outras sessões caem, a menos que a senha tenha sido criada pelo próprio dono do e-mail ("Esqueci a
 * senha", que marca `senha_do_dono`). Conta criada pelo código não tem senha, então nada muda para ela.
 */
async function descartarSenhaDeTerceiro(supabase: Awaited<ReturnType<typeof createClient>>, usuario: { id: string; app_metadata?: Record<string, unknown> }) {
  if (usuario.app_metadata?.senha_do_dono === true) return true;
  const { error } = await createAdminClient().auth.admin.updateUserById(usuario.id, { password: `${crypto.randomUUID()}${crypto.randomUUID()}` });
  if (error) return false;
  const { error: sair } = await supabase.auth.signOut({ scope: "others" });
  return !sair;
}

export async function salvarPerfil(_: Estado, form: FormData): Promise<Estado> {
  const dados = z
    .object({
      nome: z.string().trim().min(2, "Informe seu nome."),
      telefone: z
        .string()
        .transform((t) => telefoneParaE164(t))
        .refine((t) => t !== null, "Celular inválido. Ex.: (11) 98888-7777."),
    })
    .safeParse(dadosDoForm(form));
  if (!dados.success) return errosDeValidacao(dados.error);
  const supabase = await createClient();
  const { data: tutorId, error } = await supabase.rpc("salvar_perfil_tutor", { p_nome: dados.data.nome, p_telefone: dados.data.telefone! });
  if (error) {
    const duplicado = "Esse celular já está em outra conta. Use outro número ou entre com a outra conta.";
    return { ok: false, mensagem: mensagemDeErro(error, { duplicado }), erros: error.code === "23505" ? { telefone: duplicado } : undefined };
  }
  const voltar = caminhoSeguro(form.get("voltar"));
  await vincularLojaDeOrigem(supabase, tutorId, voltar);
  // A caminho do agendamento e sem nenhum pet: vai direto cadastrar o primeiro (a tela de agendar ficaria vazia).
  if (/^\/[^/]+\/agendar(\?|$)/.test(voltar)) {
    const { count } = await supabase.from("pet").select("id", { count: "exact", head: true }).eq("tutor_id", tutorId).eq("ativo", true);
    if (count === 0) return { ok: true, destino: comVoltar("/conta/pets/novo", voltar) };
  }
  return { ok: true, destino: voltar };
}

/**
 * Quem se cadastra a partir do link de uma loja passa a tê-la em Minhas lojas na hora (antes, só depois do primeiro
 * agendamento). Só cria o vínculo, sem autorização de contato; um vínculo que já existe não é tocado.
 */
async function vincularLojaDeOrigem(supabase: Awaited<ReturnType<typeof createClient>>, tutorId: string | null, voltar: string) {
  const slug = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:[/?]|$)/.exec(voltar)?.[1];
  if (!slug || !tutorId || ["conta", "painel", "entrar", "senha", "auth", "c"].includes(slug)) return;
  const loja = await lojaPorSlug(slug);
  if (!loja) return;
  const { data: vinculo } = await supabase.from("tutor_petshop").select("tutor_id").eq("tutor_id", tutorId).eq("petshop_id", loja.id).maybeSingle();
  if (!vinculo) await supabase.rpc("registrar_consentimento", { p_petshop_id: loja.id, p_contato: false });
}

export async function sairTutor() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/conta/entrar");
}
