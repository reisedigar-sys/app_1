import { createClient } from "@/lib/supabase/server";
import { FormularioTrocarEmail } from "./formulario-trocar-email";
import { Cartao } from "./ui";

/**
 * E-mail de acesso da conta logada, com a troca. Lê o usuário no servidor de autenticação (e não o token da sessão),
 * para mostrar o e-mail já trocado e a troca que ainda espera confirmação (`new_email`).
 */
export async function EmailDaConta({ className = "" }: { className?: string }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const usuario = data.user;
  if (!usuario) return null;
  return (
    <Cartao className={className}>
      <h2 className="mb-1 font-medium">E-mail de acesso</h2>
      <p className="text-sm break-all" data-testid="email-da-conta">
        {usuario.email}
      </p>
      <p className="mt-1 text-xs text-neutral-500">É com ele que você entra e recebe o link de “Esqueci a senha”.</p>
      {usuario.new_email && (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Troca para <strong className="break-all">{usuario.new_email}</strong> esperando confirmação. Abra o link enviado para o e-mail novo e o
          enviado para o atual.
        </p>
      )}
      <details className="mt-3 group">
        <summary className="min-h-11 cursor-pointer content-center text-sm font-medium text-marca-700 dark:text-marca-400">Trocar e-mail</summary>
        <div className="pt-2">
          <FormularioTrocarEmail />
        </div>
      </details>
    </Cartao>
  );
}
