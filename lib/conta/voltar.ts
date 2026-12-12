/** Caminho de retorno depois do login: só caminhos internos (evita redirecionar para outro site). */
export function caminhoSeguro(valor: unknown, padrao = "/conta"): string {
  if (typeof valor !== "string" || !valor.startsWith("/") || valor.startsWith("//") || valor.includes("\\")) return padrao;
  // O navegador e o `new URL` descartam tab e quebra de linha: "/\t/site.com" viraria "//site.com" (outro site).
  if (/[\x00-\x20\x7f]/.test(valor)) return padrao;
  const base = "http://interno.invalid";
  const url = new URL(valor, base);
  if (url.origin !== base) return padrao;
  return url.pathname + url.search + url.hash;
}

export const comVoltar = (caminho: string, voltar: string) => `${caminho}?voltar=${encodeURIComponent(voltar)}`;
