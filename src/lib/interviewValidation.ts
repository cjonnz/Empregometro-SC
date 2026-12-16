import { z } from "zod";
import { runDeterministicContentModeration } from "./moderation";
import type {
  InterviewCategory,
  InterviewInterpretationResult,
  InterviewFollowUpQuestion,
} from "../types";

export const INTERVIEW_CATEGORY_VALUES = [
  "compensation",
  "work_environment",
  "career_growth",
  "safety_and_structure",
  "leadership",
  "benefits",
  "general_experience",
  "positive_points",
  "negative_points",
  "additional_comments",
] as const;

export const InterviewCategorySchema = z.enum(INTERVIEW_CATEGORY_VALUES);

export const InterviewExtractedTopicSchema = z
  .object({
    category: InterviewCategorySchema,
    mentioned: z.boolean(),
    evidence: z.string().trim().min(1).max(600),
    normalized_information: z.string().trim().min(1).max(600),
    confidence: z.number().min(0).max(1),
    needs_confirmation: z.boolean(),
  })
  .strict();

export const InterviewFollowUpQuestionSchema = z
  .object({
    target_category: InterviewCategorySchema,
    question: z.string().trim().min(5).max(320),
    reason: z.string().trim().min(3).max(240),
    priority: z.enum(["low", "medium", "high"]),
  })
  .strict();

export const StructuredFieldsSchema = z
  .object({
    role: z.string().trim().max(120).optional(),
    department: z.string().trim().max(100).optional(),
    employeeStatus: z.enum(["current", "former"]).optional(),
    contractType: z
      .enum(["CLT", "PJ", "Estágio", "Jovem Aprendiz", "Temporário", "Cooperado"])
      .optional(),
    workModel: z.enum(["100% Remoto", "Híbrido", "Presencial"]).optional(),
    workShift: z
      .enum([
        "Diurno / Comercial",
        "1º Turno (Manhã)",
        "2º Turno (Tarde)",
        "3º Turno (Noite)",
        "Revezamento",
        "Flexível",
      ])
      .optional(),
    workYears: z
      .enum(["< 1 ano", "1 a 2 anos", "3 a 5 anos", "mais de 5 anos"])
      .optional(),
    monthlySalary: z.number().min(300).max(250000).optional(),
    yearlyBonus: z.number().min(0).max(2000000).optional(),
    seniority: z
      .enum([
        "Estágio",
        "Júnior",
        "Pleno",
        "Sênior",
        "Especialista / Lead",
        "Gerência / Coordenação",
      ])
      .optional(),
    benefits: z.array(z.string().trim().min(1).max(80)).max(15).optional(),
    pros_summary: z.string().trim().max(1500).optional(),
    cons_summary: z.string().trim().max(1500).optional(),
    additional_comments: z.string().trim().max(1500).optional(),
    interview_stages: z.array(z.string().trim().min(1).max(160)).max(15).optional(),
    interview_questions: z.array(z.string().trim().min(1).max(400)).max(15).optional(),
    interview_advice: z.string().trim().max(1500).optional(),
    interview_experience: z.enum(["Positiva", "Neutra", "Negativa"]).optional(),
    interview_difficulty: z.enum(["Fácil", "Médio", "Difícil"]).optional(),
    interview_got_offer: z
      .enum([
        "Recebeu e aceitou",
        "Recebeu e recusou",
        "Não recebeu proposta",
        "Aguardando resposta",
      ])
      .optional(),
    interview_duration_weeks: z.number().int().min(1).max(52).optional(),
  })
  .strict()
  .optional();

export const InterviewInterpretationSchema = z
  .object({
    identified_topics: z.array(InterviewExtractedTopicSchema).max(20),
    missing_topics: z.array(InterviewCategorySchema).max(10),
    contradictions: z.array(z.string().trim().min(1).max(320)).max(10),
    follow_up_questions: z.array(InterviewFollowUpQuestionSchema).max(12),
    additional_observations: z.array(z.string().trim().min(1).max(320)).max(10),
    structured_fields: StructuredFieldsSchema,
  })
  .strict();

export const InterpretRequestSchema = z
  .object({
    interviewId: z.string().trim().regex(/^[a-zA-Z0-9_-]{4,128}$/),
    contributionType: z.enum(["review", "salary", "interview"]),
    mode: z.enum(["interview", "free", "traditional"]),
    questionKey: z.string().trim().min(1).max(80).optional(),
    companyName: z.string().trim().max(140).optional(),
    text: z.string().trim().min(3).max(8000),
    answeredCategories: z.array(InterviewCategorySchema).max(10).default([]),
    skippedCategories: z.array(InterviewCategorySchema).max(10).default([]),
    followUpCountsByCategory: z.record(z.string(), z.number().int().min(0).max(10)).default({}),
    totalFollowUpsAsked: z.number().int().min(0).max(50).default(0),
    askedFollowUpQuestions: z.array(z.string().trim().max(320)).max(20).default([]),
    compactContextSummary: z.string().trim().max(1500).optional(),
    requestId: z.string().trim().regex(/^[a-zA-Z0-9_.:-]{6,128}$/).optional(),
  })
  .strict();

export interface InterpretLimits {
  maxPerCategory: number;
  maxTotal: number;
}

export const CATEGORY_LABELS_PT: Record<InterviewCategory, string> = {
  compensation: "Salário e Adicionais",
  work_environment: "Ambiente e Rotina de Trabalho",
  career_growth: "Crescimento e Plano de Carreira",
  safety_and_structure: "Segurança e Estrutura",
  leadership: "Liderança e Gestão",
  benefits: "Benefícios e PLR",
  general_experience: "Experiência Geral e Cargo",
  positive_points: "Pontos Positivos",
  negative_points: "Pontos de Atenção / Negativos",
  additional_comments: "Comentários Adicionais",
};

function normalizeForEvidenceCheck(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Garante que a evidência citada pela IA exista de fato (ou tenha correspondência lexical fiel)
 * no relato original do trabalhador, evitando invenção ou alucinação.
 */
export function evidenceMatchesSourceText(sourceText: string, evidence: string): boolean {
  const normSrc = normalizeForEvidenceCheck(sourceText);
  const normEv = normalizeForEvidenceCheck(evidence);
  if (!normEv || normEv.length < 3) return false;
  if (normSrc.includes(normEv)) return true;

  // Tolerância a pequenas pontuações/cortes: exige >= 65% das palavras de 3+ letras no texto original
  const words = normEv.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  if (words.length === 0) return false;
  const matched = words.filter((w) => normSrc.includes(w));
  return matched.length / words.length >= 0.65;
}

/**
 * Valida, limpa e aplica políticas de segurança/limites ao resultado retornado pelo Gemini.
 */
export function validateAndFilterInterpretation(
  raw: unknown,
  sourceText: string,
  options: {
    answeredCategories: InterviewCategory[];
    skippedCategories: InterviewCategory[];
    followUpCountsByCategory: Record<string, number>;
    totalFollowUpsAsked: number;
    askedFollowUpQuestions: string[];
    limits: InterpretLimits;
  }
): InterviewInterpretationResult {
  const parsed = InterviewInterpretationSchema.parse(raw);

  const skippedSet = new Set<InterviewCategory>(options.skippedCategories);
  const askedNormSet = new Set(
    options.askedFollowUpQuestions.map((q) => normalizeForEvidenceCheck(q))
  );

  // Filtra tópicos sem evidência válida no texto enviado
  const verifiedTopics = parsed.identified_topics.filter(
    (topic) =>
      topic.mentioned &&
      evidenceMatchesSourceText(sourceText, topic.evidence)
  );

  const missingTopics = parsed.missing_topics.filter(
    (cat) => !skippedSet.has(cat) && !options.answeredCategories.includes(cat)
  );

  let remainingGlobal = Math.max(0, options.limits.maxTotal - options.totalFollowUpsAsked);
  const localCategoryCounter: Record<string, number> = { ...options.followUpCountsByCategory };
  const filteredQuestions: InterviewFollowUpQuestion[] = [];

  for (const q of parsed.follow_up_questions) {
    if (remainingGlobal <= 0) break;
    if (skippedSet.has(q.target_category)) continue;

    const currentCatCount = Number(localCategoryCounter[q.target_category] || 0);
    if (currentCatCount >= options.limits.maxPerCategory) continue;

    const normQ = normalizeForEvidenceCheck(q.question);
    if (askedNormSet.has(normQ)) continue;

    // Bloqueia perguntas que induzam notas numéricas ou inventem opinião
    if (/\bquantas\s+estrelas\b|\bnota\s+de\s+0\s+a\s+5\b/i.test(q.question)) {
      continue;
    }

    askedNormSet.add(normQ);
    localCategoryCounter[q.target_category] = currentCatCount + 1;
    remainingGlobal -= 1;
    filteredQuestions.push(q);
  }

  return {
    identified_topics: verifiedTopics,
    missing_topics: Array.from(new Set(missingTopics)),
    contradictions: parsed.contradictions,
    follow_up_questions: filteredQuestions,
    additional_observations: parsed.additional_observations,
    structured_fields: parsed.structured_fields,
  };
}

export class InterviewValidationService {
  static validateCategory(category: string): category is InterviewCategory {
    return (INTERVIEW_CATEGORY_VALUES as readonly string[]).includes(category);
  }

  static validateAnswerTextSafety(text: string): {
    approved: boolean;
    reason: string;
    flags: string[];
  } {
    const trimmed = (text || "").trim();
    if (!trimmed) {
      return {
        approved: false,
        reason: "Informe sua resposta ou escolha pular esta etapa opcional.",
        flags: ["empty_content"],
      };
    }
    return runDeterministicContentModeration({
      title: "",
      pros: trimmed,
      cons: "",
    });
  }

  static sanitizeIdentifier(value: string): boolean {
    return /^[a-zA-Z0-9_-]{4,128}$/.test(value);
  }
}
