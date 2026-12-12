import "server-only";
import { headers } from "next/headers";

/** Endereço do app nesta requisição (Vercel e local), para o link de um e-mail voltar para o mesmo ambiente. */
export async function origem() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const protocolo = h.get("x-forwarded-proto") ?? (host?.startsWith("127.0.0.1") || host?.startsWith("localhost") ? "http" : "https");
  return `${protocolo}://${host}`;
}
