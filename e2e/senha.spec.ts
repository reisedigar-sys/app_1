import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { botao, campo, texto } from "./util";

config({ path: [".env.local", ".env.example"], quiet: true });

// Sem servidor de e-mail no Supabase local, o link de recuperação é gerado pela API de administração,
// no mesmo formato do modelo de e-mail (token_hash + type).
function admin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
}

test("tutor que esqueceu a senha cria uma nova pelo link e entra com ela", async ({ page, browser }) => {
  const email = `senha-${Date.now()}@e2e.test`;
  const supabase = admin();
  const { data: criado, error } = await supabase.auth.admin.createUser({ email, password: "senha-antiga-1", email_confirm: true });
  expect(error).toBeNull();

  await page.goto("/conta/entrar?modo=senha");
  await page.getByRole("link", { name: "Esqueci a senha" }).click();
  await expect(page.getByRole("heading", { name: "Esqueci a senha" })).toBeVisible();
  await expect(campo(page, "E-mail")).toBeVisible();

  const { data } = await supabase.auth.admin.generateLink({ type: "recovery", email });
  await page.goto(`/auth/confirmar?token_hash=${data.properties!.hashed_token}&type=recovery&next=${encodeURIComponent("/senha/nova?para=tutor")}`);
  await expect(page.getByRole("heading", { name: "Crie sua nova senha" })).toBeVisible();
  await expect(texto(page, `Conta: ${email}`)).toBeVisible();

  await campo(page, "Nova senha").fill("senha-nova-2");
  await campo(page, "Repita a nova senha").fill("outra-coisa");
  await botao(page, "Salvar nova senha").click();
  await expect(texto(page, "As duas senhas precisam ser iguais.")).toBeVisible();
  await campo(page, "Nova senha").fill("senha-nova-2");
  await campo(page, "Repita a nova senha").fill("senha-nova-2");
  await botao(page, "Salvar nova senha").click();
  await page.waitForURL(/\/conta\//);
  // Senha criada pelo dono do e-mail: entrar pelo código não a descarta.
  const { data: depois } = await supabase.auth.admin.getUserById(criado.user!.id);
  expect(depois.user?.app_metadata.senha_do_dono).toBe(true);

  // Em outro navegador, entra com a senha nova.
  const outro = await browser.newPage();
  await outro.goto("/conta/entrar?modo=senha");
  await campo(outro, "E-mail").fill(email);
  await campo(outro, "Senha").fill("senha-nova-2");
  await botao(outro, "Entrar").click();
  await outro.waitForURL(/\/conta\//);
  await outro.close();
});

test("link de recuperação usado ou inválido pede um novo", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByRole("link", { name: "Esqueci a senha" }).click();
  await expect(page).toHaveURL(/\/senha\/esqueci\?para=equipe$/);

  await page.goto(`/auth/confirmar?token_hash=invalido&type=recovery&next=${encodeURIComponent("/senha/nova?para=equipe")}`);
  await expect(texto(page, "Esse link expirou ou já foi usado. Peça um novo.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Pedir um novo link" })).toHaveAttribute("href", "/senha/esqueci?para=equipe");
});

test("link do modelo de e-mail (sem destino) leva quem é da equipe ao painel", async ({ page }) => {
  const email = `senha-equipe-${Date.now()}@e2e.test`;
  const supabase = admin();
  const { data: criado, error } = await supabase.auth.admin.createUser({ email, password: "senha-antiga-1", email_confirm: true });
  expect(error).toBeNull();
  const moema = "20000000-0000-0000-0000-000000000003";
  const membro = await supabase.from("petshop_membro").insert({ petshop_id: moema, user_id: criado.user!.id, papel: "atendente" });
  expect(membro.error).toBeNull();

  // Mesmo formato do link de supabase/templates/recuperar-senha.html: só token_hash e type, sem `next`.
  const { data } = await supabase.auth.admin.generateLink({ type: "recovery", email });
  await page.goto(`/auth/confirmar?token_hash=${data.properties!.hashed_token}&type=recovery`);
  await expect(page.getByRole("heading", { name: "Crie sua nova senha" })).toBeVisible();
  await campo(page, "Nova senha").fill("senha-nova-2");
  await campo(page, "Repita a nova senha").fill("senha-nova-2");
  await botao(page, "Salvar nova senha").click();
  await page.waitForURL(/\/painel/);
});
