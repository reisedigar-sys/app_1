import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { botao, campo, texto } from "./util";

config({ path: [".env.local", ".env.example"], quiet: true });

// Nos projetos hospedados o cadastro pede confirmação de e-mail (o Supabase local não pede). O link do modelo padrão
// só abre a sessão no navegador do cadastro (PKCE); nos outros, a volta para /auth/confirmar falha e a pessoa entra
// com a senha, seguindo para a loja de onde veio.
function admin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
}

const LOJA = "/pet-feliz-centro";
const volta = (destino: string) => `/auth/confirmar?cadastro=tutor&next=${encodeURIComponent(destino)}`;

test("link de confirmação que não abre a sessão pede a senha e segue para a loja", async ({ page }) => {
  const email = `cadastro-senha-${Date.now()}@e2e.test`;
  const { error } = await admin().auth.admin.createUser({ email, password: "senha-segura-123", email_confirm: true });
  expect(error).toBeNull();

  // Link aberto em outro navegador: o código PKCE não abre a sessão.
  await page.goto(`${volta(`${LOJA}/agendar`)}&code=invalido`);
  await expect(page).toHaveURL(/\/conta\/entrar\?/);
  await expect(texto(page, /Se você já confirmou o e-mail, entre com sua senha/)).toBeVisible();
  await campo(page, "E-mail").fill(email);
  await campo(page, "Senha").fill("senha-segura-123");
  await botao(page, "Entrar").click();
  await expect(page).toHaveURL(new RegExp(`/conta/perfil\\?voltar=${encodeURIComponent(`${LOJA}/agendar`)}`));
});
