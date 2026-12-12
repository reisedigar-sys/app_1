import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { botao, campo, entrar, texto } from "./util";

config({ path: [".env.local", ".env.example"], quiet: true });

// O Supabase local sobe sem servidor de e-mail: o pedido de troca pelo formulário só é conferido até a validação, e o
// link de confirmação é gerado pela API de administração, no formato de supabase/templates/trocar-email.html.
function admin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
}

test("tutor vê o e-mail de acesso em Seus dados e confirma a troca pelo link", async ({ page }) => {
  const email = `email-${Date.now()}@e2e.test`;
  const novo = `email-novo-${Date.now()}@e2e.test`;
  const supabase = admin();
  const { data: criado, error } = await supabase.auth.admin.createUser({ email, password: "senha-antiga-1", email_confirm: true });
  expect(error).toBeNull();
  const tutor = await supabase.from("tutor").insert({ user_id: criado.user!.id, nome: "E2E Troca de e-mail", telefone_e164: `+55119${String(Date.now()).slice(-8)}`, email });
  expect(tutor.error).toBeNull();

  await page.goto("/conta/entrar?modo=senha");
  await campo(page, "E-mail").fill(email);
  await campo(page, "Senha").fill("senha-antiga-1");
  await botao(page, "Entrar").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/conta/entrar"));
  await page.goto("/conta/perfil");
  await expect(page.getByRole("heading", { name: "E-mail de acesso" })).toBeVisible();
  await expect(page.getByTestId("email-da-conta").filter({ visible: true })).toHaveText(email);

  await texto(page, "Trocar e-mail").click();
  await campo(page, "Novo e-mail").fill(email.toUpperCase());
  await botao(page, "Enviar link de confirmação").click();
  await expect(texto(page, "Esse já é o e-mail da sua conta.")).toBeVisible();

  // Troca pedida e ainda sem confirmação (a API gera o link do e-mail atual; o do novo tem o mesmo formato).
  const { data } = await supabase.auth.admin.generateLink({ type: "email_change_current", email, newEmail: novo });
  await page.reload();
  await expect(texto(page, /esperando confirmação/)).toContainText(novo);

  await page.goto(`/auth/confirmar?token_hash=${data.properties!.hashed_token}&type=email_change&next=/auth/email`);
  await expect(page.getByRole("heading", { name: "E-mail da conta" })).toBeVisible();
  await expect(texto(page, `Pronto. Agora você entra com ${novo}.`)).toBeVisible();
  await page.getByRole("link", { name: "Ir para Minha conta" }).click();
  await expect(page.getByTestId("email-da-conta").filter({ visible: true })).toHaveText(novo);

  const { data: tutorDepois } = await supabase.from("tutor").select("email").eq("user_id", criado.user!.id).single();
  expect(tutorDepois?.email).toBe(novo);
});

test("link de troca de e-mail usado ou inválido avisa", async ({ page }) => {
  await page.goto("/auth/confirmar?token_hash=invalido&type=email_change&next=/auth/email");
  await expect(texto(page, /Esse link expirou ou já foi usado/)).toBeVisible();
});

test("equipe da loja vê o próprio e-mail de acesso em Configurar", async ({ page }) => {
  const email = `email-equipe-${Date.now()}@e2e.test`;
  const supabase = admin();
  const { data: criado, error } = await supabase.auth.admin.createUser({ email, password: "senha123", email_confirm: true });
  expect(error).toBeNull();
  const moema = "20000000-0000-0000-0000-000000000003";
  const membro = await supabase.from("petshop_membro").insert({ petshop_id: moema, user_id: criado.user!.id, papel: "atendente" });
  expect(membro.error).toBeNull();

  await entrar(page, email);
  await page.waitForURL(/\/painel/);
  await page.goto(`/painel/${moema}/configurar`);
  await expect(page.getByRole("heading", { name: "E-mail de acesso" })).toBeVisible();
  await expect(page.getByTestId("email-da-conta").filter({ visible: true })).toHaveText(email);
  await texto(page, "Trocar e-mail").click();
  await campo(page, "Novo e-mail").fill("nao-e-email");
  await botao(page, "Enviar link de confirmação").click();
  await expect(texto(page, "Informe um e-mail válido.")).toBeVisible();

  // O link da troca leva quem é da equipe de volta ao painel.
  const novo = `email-equipe-novo-${Date.now()}@e2e.test`;
  const { data } = await supabase.auth.admin.generateLink({ type: "email_change_current", email, newEmail: novo });
  await page.goto(`/auth/confirmar?token_hash=${data.properties!.hashed_token}&type=email_change&next=/auth/email`);
  await expect(texto(page, `Pronto. Agora você entra com ${novo}.`)).toBeVisible();
  await expect(page.getByRole("link", { name: "Ir para o painel" })).toBeVisible();
});
