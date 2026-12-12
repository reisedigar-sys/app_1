import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { caminhoSeguro } from "@/lib/conta/voltar";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Destino dos links de e-mail do Supabase Auth (recuperação de senha, troca de e-mail, que passa `next=/auth/email`, e
 * confirmação do cadastro, que passa `cadastro=tutor|equipe` e `next` = tela de onde a pessoa veio). Aceita os dois formatos:
 * `token_hash` + `type` (modelo de e-mail do docs/ambientes.md; funciona em qualquer navegador) e `code` (modelo padrão,
 * fluxo PKCE; funciona no mesmo navegador em que o link foi pedido). Abre a sessão e segue para `next`.
 */
export async function GET(request: NextRequest) {
  const busca = request.nextUrl.searchParams;
  const cadastro = busca.get("cadastro");
  const destino = caminhoSeguro(busca.get("next"), cadastro === "tutor" ? "/conta" : cadastro === "equipe" ? "/painel" : "/senha/nova");
  const supabase = await createClient();
  const tokenHash = busca.get("token_hash");
  const codigo = busca.get("code");
  const { error } = tokenHash
    ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type: (busca.get("type") ?? "recovery") as EmailOtpType })
    : codigo
      ? await supabase.auth.exchangeCodeForSession(codigo)
      : { error: new Error("link sem token") };
  // O endereço que o navegador usou (o `nextUrl.origin` pode vir como localhost atrás de proxy, e o cookie da
  // sessão ficaria em outro host).
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const protocolo = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
  let url = new URL(destino, `${protocolo}://${host}`);
  if (error && (cadastro === "tutor" || cadastro === "equipe")) {
    // Link aberto em outro navegador (fluxo PKCE) ou já usado: o e-mail pode já estar confirmado, só falta entrar.
    // A pessoa entra com a senha e segue para o mesmo destino.
    url = new URL(cadastro === "tutor" ? "/conta/entrar" : "/entrar", url);
    url.searchParams.set("aviso", "confirmacao");
    if (cadastro === "tutor") url.searchParams.set("voltar", destino);
  } else if (error) url.searchParams.set("erro", "link");
  else if (cadastro === "tutor" || cadastro === "equipe") {
    // Link aberto no navegador do cadastro: quem criou a senha é o dono do e-mail. Entrar pelo código não a descarta.
    const { data } = await supabase.auth.getUser();
    if (data.user) await createAdminClient().auth.admin.updateUserById(data.user.id, { app_metadata: { senha_do_dono: true } });
  }
  return NextResponse.redirect(url);
}
