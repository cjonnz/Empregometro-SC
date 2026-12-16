export interface ModerationCheckResult {
  approved: boolean;
  reason: string;
  flags: string[];
}

const ZERO_WIDTH_REGEX = /[\u200B-\u200D\uFEFF\u00AD]/g;

/**
 * Normaliza texto para reduzir técnicas de evasão (acentos, leetspeak, separadores e caracteres invisíveis).
 */
export function normalizeForModeration(input: string): string {
  const withoutInvisible = (input || "").replace(ZERO_WIDTH_REGEX, "");
  const withoutDiacritics = withoutInvisible
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  const leetNormalized = withoutDiacritics
    .replace(/@/g, "a")
    .replace(/4/g, "a")
    .replace(/3/g, "e")
    .replace(/1/g, "i")
    .replace(/!/g, "i")
    .replace(/0/g, "o")
    .replace(/\$/g, "s")
    .replace(/5/g, "s")
    .replace(/7/g, "t");

  return leetNormalized.replace(/\s+/g, " ").trim();
}

/**
 * Gera versão compactada sem separadores entre letras únicas (ex.: "l.i.x.o" -> "lixo").
 */
export function collapseSpacedLetters(normalized: string): string {
  return normalized
    .replace(/(?<=\b[a-z])[.\-_*|\s]+(?=[a-z]\b)/g, "")
    .replace(/([a-z])\1{2,}/g, "$1");
}

function isValidCpfDigits(digits: string): boolean {
  if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(digits.charAt(i), 10) * (10 - i);
  }
  let rev = 11 - (sum % 11);
  if (rev >= 10) rev = 0;
  if (rev !== parseInt(digits.charAt(9), 10)) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += parseInt(digits.charAt(i), 10) * (11 - i);
  }
  rev = 11 - (sum % 11);
  if (rev >= 10) rev = 0;
  return rev === parseInt(digits.charAt(10), 10);
}

const OFFENSIVE_WORD_PATTERNS: RegExp[] = [
  /\blix[oa]s?\b/,
  /\bpessimo ser humano\b/,
  /\bcorrupt[oa]s?\b/,
  /\bladr(ao|oes|ona|onas)\b/,
  /\bcriminos[oa]s?\b/,
  /\bbandid[oa]s?\b/,
  /\bsafad[oa]s?\b/,
  /\bvagabund[oa]s?\b/,
  /\bimbecil(is)?\b/,
  /\botari[oa]s?\b/,
  /\bfilh[oa] da puta\b/,
  /\bfdp\b/,
  /\bdesgracad[oa]s?\b/,
  /\barrombad[oa]s?\b/,
  /\bcanalhas?\b/,
  /\bestelionatari[oa]s?\b/,
  /\bmerda\b/,
  /\bporcaria humana\b/,
];

// Detecção de identificação nominal de pessoas físicas (ex.: "gerente João Silva", "supervisor Carlos Pereira")
const ROLE_WITH_FULL_NAME_REGEX =
  /\b(gerente|supervisor(?:a)?|coordenador(?:a)?|diretor(?:a)?|chefe|lider|rh|encarregad[oa]|analista|colega)\s+(?:[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]{2,})(?:\s+(?:da|de|do|dos|das)\s+|\s+)[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]{2,}\b/;

export function runDeterministicContentModeration(fields: {
  title?: string;
  pros?: string;
  cons?: string;
}): ModerationCheckResult {
  const rawCombined = `${fields.title || ""}\n${fields.pros || ""}\n${fields.cons || ""}`.trim();
  if (!rawCombined) {
    return {
      approved: false,
      reason: "Informe o conteúdo do relato antes de enviar.",
      flags: ["empty_content"],
    };
  }

  const normalized = normalizeForModeration(rawCombined);
  const collapsed = collapseSpacedLetters(normalized);
  const flags: string[] = [];

  for (const pattern of OFFENSIVE_WORD_PATTERNS) {
    if (pattern.test(normalized) || pattern.test(collapsed)) {
      flags.push("offensive_or_defamatory_term");
      return {
        approved: false,
        reason:
          "O relato contém termos ofensivos ou imputações pessoais vedadas pelo Código de Conduta e pela legislação civil/penal (Arts. 138–140 do CP). Reformule mantendo o foco nos fatos de trabalho.",
        flags,
      };
    }
  }

  // PII: CPF formatado ou sequência de 11 dígitos com dígitos verificadores válidos
  const cpfFormattedRegex = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/;
  const elevenDigitsMatches = rawCombined.match(/\b\d{11}\b/g) || [];
  const hasValidCpfDigits = elevenDigitsMatches.some((seq) => isValidCpfDigits(seq));
  if (cpfFormattedRegex.test(rawCombined) || hasValidCpfDigits) {
    flags.push("pii_cpf");
    return {
      approved: false,
      reason:
        "Por conformidade com a LGPD (Lei nº 13.709/2018), não é permitido publicar CPF em relatos públicos.",
      flags,
    };
  }

  // PII: Telefone (DDD + 8 ou 9 dígitos) e e-mail
  const phoneRegex = /(?:\+55\s?)?(?:\(\d{2}\)\s?|\b\d{2}\s)(?:9\d{4}|\d{4})[-.\s]?\d{4}\b/;
  const emailRegex = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
  if (phoneRegex.test(rawCombined) || emailRegex.test(rawCombined)) {
    flags.push("pii_contact");
    return {
      approved: false,
      reason:
        "Por conformidade com a LGPD (Lei nº 13.709/2018), não é permitido publicar telefone, WhatsApp ou e-mail em relatos públicos.",
      flags,
    };
  }

  // Identificação nominal de pessoa física ligada a cargo
  if (ROLE_WITH_FULL_NAME_REGEX.test(rawCombined)) {
    flags.push("named_individual");
    return {
      approved: false,
      reason:
        "Evite identificar gestores ou colegas pelo nome completo. Use referências genéricas como 'a liderança', 'a gestão' ou 'a supervisão'.",
      flags,
    };
  }

  // Anti-spam de repetição extrema (ex.: mesmo caractere repetido 15+ vezes ou links excessivos)
  if (/(.)\1{14,}/.test(rawCombined) || (rawCombined.match(/https?:\/\//gi) || []).length >= 3) {
    flags.push("spam_pattern");
    return {
      approved: false,
      reason:
        "O conteúdo apresenta padrão de repetição ou excesso de links incompatível com o Código de Conduta.",
      flags,
    };
  }

  return { approved: true, reason: "", flags: [] };
}
