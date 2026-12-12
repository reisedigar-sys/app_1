import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { botao, campo, entrarComCodigo, texto } from "./util";

config({ path: [".env.local", ".env.example"], quiet: true });

function admin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
}

const LOJA = "/pet-feliz-centro";
const AGENDAR = `${LOJA}/agendar`;

test("tutor novo entra pelo código, sem senha, e vai do perfil ao primeiro pet e de volta para a loja", async ({ page }) => {
  const sufixo = Date.now().toString().slice(-8);
  await page.goto(LOJA);
  await page.getByRole("link", { name: "Agendar banho e tosa" }).click();
  await expect(page).toHaveURL(/\/conta\/entrar\?voltar=/);
  await expect(campo(page, "Senha")).toHaveCount(0);

  // Código errado avisa e deixa tentar de novo (sem pedir outro: o Supabase limita novos envios por um minuto).
  const email = `codigo-${sufixo}@e2e.test`;
  await campo(page, "Seu e-mail").fill(email);
  await botao(page, "Receber código").click();
  await campo(page, "Código").fill("000000");
  await botao(page, "Entrar").click();
  await expect(texto(page, /Código (incorreto|vencido)/)).toBeVisible();
  const { data } = await admin().auth.admin.generateLink({ type: "magiclink", email });
  await campo(page, "Código").fill(data.properties!.email_otp);
  await botao(page, "Entrar").click();
  await expect(page.getByRole("heading", { name: "Seus dados" })).toBeVisible();
  await campo(page, "Seu nome").fill("E2E Código");
  await campo(page, "Celular (WhatsApp)").fill(`117${sufixo}`);
  await botao(page, "Salvar e continuar").click();

  await expect(page.getByRole("heading", { name: "Cadastrar pet" })).toBeVisible();
  await campo(page, "Nome").fill("Bolinha");
  for (const radio of [page.getByRole("radio", { name: /^Pequeno / }), page.getByRole("radio", { name: "Curta", exact: true })]) {
    await page.locator("label").filter({ has: radio }).click();
  }
  await botao(page, "Cadastrar pet").click();
  await expect(page).toHaveURL(new RegExp(`${AGENDAR}$`));
  await expect(texto(page, "Quem vai tomar banho?")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Bolinha/ })).toHaveCount(1);
});

test("conta criada antes por outra pessoa com senha perde a senha quando o dono do e-mail entra pelo código", async ({ page }) => {
  const email = `pre-${Date.now()}@e2e.test`;
  const { error } = await admin().auth.admin.createUser({ email, password: "senha-do-intruso-1", email_confirm: false });
  expect(error).toBeNull();

  await page.goto("/conta/entrar");
  await entrarComCodigo(page, email);
  await expect(page.getByRole("heading", { name: "Seus dados" })).toBeVisible();

  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { error: login } = await anon.auth.signInWithPassword({ email, password: "senha-do-intruso-1" });
  expect(login).not.toBeNull();
});

test("senha criada pelo dono em Esqueci a senha continua valendo depois de entrar pelo código", async ({ page }) => {
  const email = `dono-${Date.now()}@e2e.test`;
  const { data: criado, error } = await admin().auth.admin.createUser({ email, password: "senha-segura-123", email_confirm: true, app_metadata: { senha_do_dono: true } });
  expect(error).toBeNull();
  expect(criado.user).not.toBeNull();
  await page.goto("/conta/entrar");
  await entrarComCodigo(page, email);
  await expect(page.getByRole("heading", { name: "Seus dados" })).toBeVisible();
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { error: login } = await anon.auth.signInWithPassword({ email, password: "senha-segura-123" });
  expect(login).toBeNull();
});

test("quem já tem senha ainda entra com ela", async ({ page }) => {
  const email = `senha-${Date.now()}@e2e.test`;
  const { error } = await admin().auth.admin.createUser({ email, password: "senha-segura-123", email_confirm: true });
  expect(error).toBeNull();
  await page.goto(`/conta/entrar?voltar=${encodeURIComponent(AGENDAR)}`);
  await page.getByRole("link", { name: "Prefiro entrar com senha" }).click();
  await campo(page, "E-mail").fill(email);
  await campo(page, "Senha").fill("senha-segura-123");
  await botao(page, "Entrar").click();
  await expect(page).toHaveURL(new RegExp(`/conta/perfil\\?voltar=${encodeURIComponent(AGENDAR)}`));
});

test("link do e-mail que não abre a sessão leva para entrar e segue para a loja", async ({ page }) => {
  // Link aberto em outro navegador: o código PKCE não abre a sessão.
  await page.goto(`/auth/confirmar?cadastro=tutor&next=${encodeURIComponent(AGENDAR)}&code=invalido`);
  await expect(page).toHaveURL(new RegExp(`/conta/entrar\\?.*voltar=${encodeURIComponent(AGENDAR)}`));
  await expect(texto(page, /Não deu para abrir sua conta por esse link/)).toBeVisible();
  await expect(campo(page, "Seu e-mail")).toBeVisible();
});
