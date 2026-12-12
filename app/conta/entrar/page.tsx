import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Aviso, Carregando } from "@/components/ui";
import { caminhoSeguro } from "@/lib/conta/voltar";
import { FormularioCodigo, FormularioEntrarTutor } from "../formularios";

export const metadata: Metadata = { title: "Entrar" };

export default function EntrarTutorPage({ searchParams }: PageProps<"/conta/entrar">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-10">
      <div>
        <h1 className="text-2xl font-semibold text-marca-700 dark:text-marca-400">Salão do Pet</h1>
        <p className="text-sm text-neutral-500">Entre ou crie sua conta para agendar banho e tosa.</p>
      </div>
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Conteudo({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const voltar = caminhoSeguro(sp.voltar);
  const senha = sp.modo === "senha";
  const aviso = sp.aviso === "confirmacao";
  const q = (modo?: string) => `/conta/entrar?${new URLSearchParams({ ...(modo ? { modo } : {}), voltar }).toString()}`;
  const link = "min-h-10 text-center text-sm font-medium text-marca-700 underline dark:text-marca-400";
  return (
    <div className="flex flex-col gap-6">
      {aviso && (
        <Aviso tipo="info">Não deu para abrir sua conta por esse link. Peça um código abaixo ou, se já tem senha, entre com ela.</Aviso>
      )}
      {senha ? (
        <>
          <FormularioEntrarTutor voltar={voltar} />
          <Link href="/senha/esqueci" className={link}>
            Esqueci a senha
          </Link>
          <Link href={q()} replace className={link}>
            Entrar com código por e-mail
          </Link>
        </>
      ) : (
        <>
          <FormularioCodigo voltar={voltar} />
          <Link href={q("senha")} replace className={link}>
            Prefiro entrar com senha
          </Link>
        </>
      )}
    </div>
  );
}
