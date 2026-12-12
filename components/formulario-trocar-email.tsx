"use client";

import { trocarEmail } from "@/app/auth/email/acoes";
import { FormAcao } from "./form-acao";
import { Campo } from "./ui";

export function FormularioTrocarEmail() {
  return (
    <FormAcao acao={trocarEmail} rotuloEnviar="Enviar link de confirmação">
      {(erros, valores) => (
        <Campo
          rotulo="Novo e-mail"
          nome="email"
          type="email"
          autoComplete="email"
          defaultValue={valores.email}
          erro={erros.email}
          ajuda="A troca só vale depois que você abrir os links de confirmação."
        />
      )}
    </FormAcao>
  );
}
