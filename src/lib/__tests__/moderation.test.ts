import { describe, it, expect } from "vitest";
import {
  normalizeForModeration,
  collapseSpacedLetters,
  runDeterministicContentModeration,
} from "../moderation";

describe("moderation (Anti-evasion & LGPD PII checks)", () => {
  it("normalizes diacritics, zero-width chars, and leetspeak", () => {
    const raw = "L\u200B1\uFEFFX0 c0rrup7@";
    const norm = normalizeForModeration(raw);
    expect(norm).toBe("lixo corrupta");
  });

  it("collapses spaced evasion attempts such as l.i.x.o", () => {
    const norm = normalizeForModeration("l.i.x.o total");
    const collapsed = collapseSpacedLetters(norm);
    expect(collapsed).toContain("lixo");
  });

  it("blocks offensive / defamatory words even with obfuscation", () => {
    const res = runDeterministicContentModeration({
      title: "Gestão com postura inadequada",
      pros: "Equipe de colegas muito colaborativa no dia a dia.",
      cons: "A diretoria trata a equipe como l.i.x.o e tem atitudes b4nd1d4s.",
    });
    expect(res.approved).toBe(false);
    expect(res.flags).toContain("offensive_or_defamatory_term");
  });

  it("blocks formatted CPF and unformatted 11-digit valid CPF while ignoring invalid 11-digit numbers", () => {
    const formattedCpf = runDeterministicContentModeration({
      title: "Experiência operacional no turno da manhã",
      pros: "Pagamento sempre caiu em dia conforme contrato assinado.",
      cons: "Solicitaram o documento 123.456.789-00 sem justificativa formal.",
    });
    expect(formattedCpf.approved).toBe(false);
    expect(formattedCpf.flags).toContain("pii_cpf");

    // 52998224725 is a mathematically valid CPF checksum
    const validRawCpf = runDeterministicContentModeration({
      title: "Relato administrativo sobre processos internos",
      pros: "Horário flexível para conciliar estudos universitários.",
      cons: "Exposição indevida do cadastro 52998224725 em mural interno.",
    });
    expect(validRawCpf.approved).toBe(false);
    expect(validRawCpf.flags).toContain("pii_cpf");

    // 11111111111 is NOT a valid CPF
    const invalidDigits = runDeterministicContentModeration({
      title: "Relato sobre código interno de chamada",
      pros: "Ambiente organizado, equipamentos novos e liderança acessível.",
      cons: "Ramal de suporte 11111111111 costuma ficar congestionado na sexta.",
    });
    expect(invalidDigits.approved).toBe(true);
  });

  it("blocks phone numbers and personal emails", () => {
    const phoneRes = runDeterministicContentModeration({
      title: "Atendimento comercial em expansão",
      pros: "Treinamento inicial bem estruturado com material claro.",
      cons: "Me ligavam no (11) 98765-4321 fora do expediente constantemente.",
    });
    expect(phoneRes.approved).toBe(false);
    expect(phoneRes.flags).toContain("pii_contact");

    const emailRes = runDeterministicContentModeration({
      title: "Fluxo de aprovação no financeiro",
      pros: "Benefícios completos e vale-alimentação competitivo.",
      cons: "Contatar fulano@empresa.com.br demora dias para responder.",
    });
    expect(emailRes.approved).toBe(false);
    expect(emailRes.flags).toContain("pii_contact");
  });

  it("blocks role + full name identification of individuals", () => {
    const res = runDeterministicContentModeration({
      title: "Operação logística na filial Sul",
      pros: "Estrutura física segura e refeitório no local.",
      cons: "O gerente Marcos Pereira cobrava metas fora do horário contratual.",
    });
    expect(res.approved).toBe(false);
    expect(res.flags).toContain("named_individual");
  });

  it("approves constructive factual reviews without PII or insults", () => {
    const res = runDeterministicContentModeration({
      title: "Boa escola técnica com rotina puxada no fechamento",
      pros: "Salário compatível com o mercado, PLR semestral e equipe acolhedora.",
      cons: "Falta planejamento prévio nas semanas de auditoria, gerando horas extras.",
    });
    expect(res.approved).toBe(true);
    expect(res.flags).toEqual([]);
  });
});
