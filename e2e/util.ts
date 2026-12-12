import { expect, type Page } from "@playwright/test";

// O roteador do Next mantém telas visitadas escondidas no DOM; os helpers miram só o que está visível.
export const campo = (page: Page, rotulo: string | RegExp, exact = true) =>
  page.getByLabel(rotulo, { exact }).filter({ visible: true });

export const botao = (page: Page, nome: string | RegExp) => page.getByRole("button", { name: nome }).filter({ visible: true });

export const texto = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true });

/** Item do menu do dia a dia (barra de baixo no celular). */
export async function menu(page: Page, rotulo: string) {
  const nav = page.getByRole("navigation", { name: "Painel da loja" });
  await nav.getByRole("link", { name: rotulo, exact: true }).click();
  await expect(nav.getByRole("link", { name: rotulo, exact: true })).toHaveAttribute("aria-current", "page");
}

/** Tela de configuração; fora de "Configurar", entra nele primeiro. */
export async function abrir(page: Page, rotulo: string) {
  if (!(await page.getByRole("navigation", { name: "Configuração da loja" }).isVisible())) await menu(page, "Configurar");
  await page.getByRole("navigation", { name: "Configuração da loja" }).getByRole("link", { name: rotulo, exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Configuração da loja" }).getByRole("link", { name: rotulo, exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
}

export async function entrar(page: Page, email: string, senha = "senha123") {
  await page.goto("/entrar");
  await campo(page, "E-mail").fill(email);
  await campo(page, "Senha").fill(senha);
  await botao(page, "Entrar").click();
}

/**
 * Tutor entra (ou cria a conta) pelo código do e-mail. O Supabase local não envia e-mail: o código é gerado pela API de
 * administração (o último gerado é o que vale).
 */
export async function entrarComCodigo(page: Page, email: string) {
  const { createClient } = await import("@supabase/supabase-js");
  const { config } = await import("dotenv");
  config({ path: [".env.local", ".env.example"], quiet: true });
  const sem = page.getByRole("link", { name: "Entrar sem senha, com código por e-mail" }).filter({ visible: true });
  // Espera a tela carregar antes de decidir: senão o link ainda não existe e o teste segue sem clicar.
  await expect(sem.or(campo(page, "Seu e-mail")).first()).toBeVisible();
  if (await sem.count()) await sem.click();
  await campo(page, "Seu e-mail").fill(email);
  await botao(page, "Receber código").click();
  await expect(page.getByText(`Enviamos um código para ${email}.`, { exact: false }).filter({ visible: true })).toBeVisible();
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  expect(error).toBeNull();
  await campo(page, "Código").fill(data.properties!.email_otp);
  await botao(page, "Entrar").click();
}
