import type { Metadata } from "next";
import { Suspense } from "react";
import { Aviso, BotaoLink, Carregando } from "@/components/ui";
import { minhasLojas } from "@/lib/painel/sessao";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "E-mail da conta" };

/** Fim dos links de troca de e-mail (via /auth/confirmar): diz o que já foi confirmado e o que falta. */
export default function EmailPage({ searchParams }: PageProps<"/auth/email">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold">E-mail da conta</h1>
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Conteudo({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { erro } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const usuario = data.user;
  if (erro)
    return (
      <Aviso tipo="erro">
        Esse link expirou ou já foi usado. Entre na sua conta e peça a troca de novo em Seus dados (cliente) ou em Configurar (loja).
      </Aviso>
    );
  // Primeiro dos dois links abertos em outro navegador: o Supabase aceita, mas não abre sessão.
  if (!usuario)
    return (
      <>
        <Aviso tipo="ok">Link confirmado. Se você ainda não abriu o link enviado ao outro e-mail, abra também. Depois entre com o e-mail novo.</Aviso>
        <BotaoLink href="/conta/entrar">Entrar</BotaoLink>
      </>
    );
  const daEquipe = (await minhasLojas()).length > 0;
  return (
    <>
      {usuario.new_email ? (
        <Aviso tipo="alerta">
          Link confirmado. Falta abrir o link enviado para <strong className="break-all">{usuario.new_email}</strong>. Até lá, você continua entrando com{" "}
          <span className="break-all">{usuario.email}</span>.
        </Aviso>
      ) : (
        <Aviso tipo="ok">
          Pronto. Agora você entra com <strong className="break-all">{usuario.email}</strong>.
        </Aviso>
      )}
      <BotaoLink href={daEquipe ? "/painel" : "/conta/perfil"}>{daEquipe ? "Ir para o painel" : "Ir para Minha conta"}</BotaoLink>
    </>
  );
}
