import { describe, expect, it } from "vitest";
import { caminhoSeguro } from "./voltar";

describe("caminhoSeguro", () => {
  it("aceita só caminhos internos", () => {
    expect(caminhoSeguro("/pet-feliz-centro/agendar")).toBe("/pet-feliz-centro/agendar");
    expect(caminhoSeguro("https://golpe.com")).toBe("/conta");
    expect(caminhoSeguro("//golpe.com")).toBe("/conta");
    expect(caminhoSeguro("/\\golpe.com")).toBe("/conta");
    expect(caminhoSeguro(undefined, "/x")).toBe("/x");
    expect(caminhoSeguro("/senha/nova?para=tutor")).toBe("/senha/nova?para=tutor");
  });

  it("recusa tab, quebra de linha e espaço, que o navegador descarta (\"/\\t/golpe.com\" vira \"//golpe.com\")", () => {
    for (const v of ["/\t/golpe.com", "/\n/golpe.com", "/\r/golpe.com", "/ /golpe.com"]) {
      expect(caminhoSeguro(v)).toBe("/conta");
    }
  });
});
