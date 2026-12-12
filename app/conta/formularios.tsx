"use client";

import { useActionState, useEffect, useState } from "react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Aviso, Campo } from "@/components/ui";
import { cadastrarTutor, entrarComCodigo, entrarTutor, enviarCodigo, salvarPerfil } from "./acoes";

/** Entrar ou criar conta com um código enviado por e-mail: sem senha e sem sair do app. */
export function FormularioCodigo({ voltar }: { voltar: string }) {
  const [envio, pedirCodigo] = useActionState(enviarCodigo, {});
  const [entrada, entrar] = useActionState(entrarComCodigo, {});
  const [trocar, setTrocar] = useState(false);
  const email = envio.valores?.email ?? "";
  const pedir = (form: FormData) => {
    setTrocar(false);
    pedirCodigo(form);
  };
  useEffect(() => {
    if (entrada.destino) window.location.assign(entrada.destino);
  }, [entrada.destino]);

  if (!envio.ok || trocar)
    return (
      <form action={pedir} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="voltar" value={voltar} />
        <Campo rotulo="Seu e-mail" nome="email" type="email" autoComplete="email" inputMode="email" defaultValue={email} erro={envio.erros?.email} />
        {envio.mensagem && !envio.ok && <Aviso tipo="erro">{envio.mensagem}</Aviso>}
        <BotaoEnviar>Receber código</BotaoEnviar>
        <p className="text-center text-xs text-neutral-500">Sem senha: mandamos um código para o seu e-mail. Se for a primeira vez, a conta é criada.</p>
      </form>
    );

  return (
    <div className="flex flex-col gap-4">
      <form action={entrar} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="voltar" value={voltar} />
        <input type="hidden" name="email" value={email} />
        <Aviso tipo="ok">{envio.mensagem}</Aviso>
        <Campo
          rotulo="Código"
          nome="codigo"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={10}
          autoFocus
          erro={entrada.erros?.codigo}
          ajuda="Digite os números que chegaram no e-mail."
        />
        {entrada.mensagem && !entrada.ok && <Aviso tipo="erro">{entrada.mensagem}</Aviso>}
        <BotaoEnviar>Entrar</BotaoEnviar>
      </form>
      <div className="flex justify-between gap-2 text-sm">
        <button type="button" onClick={() => setTrocar(true)} className="min-h-10 font-medium text-marca-700 dark:text-marca-400">
          Trocar e-mail
        </button>
        <form action={pedir}>
          <input type="hidden" name="voltar" value={voltar} />
          <input type="hidden" name="email" value={email} />
          <button type="submit" className="min-h-10 font-medium text-marca-700 dark:text-marca-400">
            Mandar outro código
          </button>
        </form>
      </div>
    </div>
  );
}

export function FormularioEntrarTutor({ voltar }: { voltar: string }) {
  return (
    <FormAcao acao={entrarTutor} rotuloEnviar="Entrar">
      {(erros) => (
        <>
          <input type="hidden" name="voltar" value={voltar} />
          <Campo rotulo="E-mail" nome="email" type="email" autoComplete="email" erro={erros.email} />
          <Campo rotulo="Senha" nome="senha" type="password" autoComplete="current-password" erro={erros.senha} />
        </>
      )}
    </FormAcao>
  );
}

export function FormularioCadastroTutor({ voltar }: { voltar: string }) {
  return (
    <FormAcao acao={cadastrarTutor} rotuloEnviar="Criar conta">
      {(erros) => (
        <>
          <input type="hidden" name="voltar" value={voltar} />
          <Campo rotulo="E-mail" nome="email" type="email" autoComplete="email" erro={erros.email} />
          <Campo rotulo="Senha" nome="senha" type="password" autoComplete="new-password" erro={erros.senha} ajuda="Pelo menos 8 caracteres." />
        </>
      )}
    </FormAcao>
  );
}

export function FormularioPerfil({ voltar, nome, telefone }: { voltar: string; nome?: string; telefone?: string }) {
  return (
    <FormAcao acao={salvarPerfil} rotuloEnviar="Salvar e continuar">
      {(erros) => (
        <>
          <input type="hidden" name="voltar" value={voltar} />
          <Campo rotulo="Seu nome" nome="nome" autoComplete="name" defaultValue={nome} erro={erros.nome} />
          <Campo
            rotulo="Celular (WhatsApp)"
            nome="telefone"
            type="tel"
            autoComplete="tel"
            placeholder="(11) 98888-7777"
            defaultValue={telefone}
            erro={erros.telefone}
            ajuda="A loja usa para confirmar o horário e avisar quando o pet estiver pronto."
          />
        </>
      )}
    </FormAcao>
  );
}
