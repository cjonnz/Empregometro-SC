import type {
  ContributionKind,
  InterviewCategory,
  InterviewDraftPayload,
  InterviewFollowUpQuestion,
  InterviewInterpretationResult,
  InterviewSession,
  InterviewWorkflowState,
} from "../types";

export interface InterviewStepDefinition {
  key: string;
  workflowState: InterviewWorkflowState;
  category: InterviewCategory;
  title: string;
  explanation: string;
  example: string;
  required: boolean;
  allowSkip: boolean;
  allowsVoice: boolean;
}

export const REVIEW_GUIDED_STEPS: InterviewStepDefinition[] = [
  {
    key: "company",
    workflowState: "identifying_company",
    category: "general_experience",
    title: "Qual empresa você vai avaliar?",
    explanation:
      "Selecione a empresa no catálogo ou cadastre um novo registro provisório vinculado ao município e estado.",
    example: "Ex: WEG S.A. (Jaraguá do Sul - SC) ou cadastrar outra empresa.",
    required: true,
    allowSkip: false,
    allowsVoice: false,
  },
  {
    key: "role_context",
    workflowState: "identifying_role",
    category: "general_experience",
    title: "Qual era seu cargo, setor, vínculo e turno?",
    explanation:
      "Essas informações ajudam outros trabalhadores a entender o contexto real do seu relato. Você pode digitar, preencher os campos ou falar livremente.",
    example:
      "Ex: Trabalhei como Operador de Produção na fundição no 2º turno (CLT) entre 2024 e 2026.",
    required: true,
    allowSkip: false,
    allowsVoice: true,
  },
  {
    key: "compensation_benefits",
    workflowState: "collecting_compensation",
    category: "compensation",
    title: "Como eram o salário, adicionais, PLR e benefícios?",
    explanation:
      "Conte sobre pontualidade no pagamento, horas extras, adicionais, PLR/PPR, vale-alimentação, plano de saúde ou fretado.",
    example:
      "Ex: Pagamento sempre em dia, VR de R$ 750, plano de saúde Unimed e PLR de 1,5 salário por ano.",
    required: false,
    allowSkip: true,
    allowsVoice: true,
  },
  {
    key: "environment_safety",
    workflowState: "collecting_environment",
    category: "work_environment",
    title: "Como é o ambiente de trabalho, rotina, segurança e estrutura?",
    explanation:
      "Descreva clima entre colegas, cobrança por metas, ritmo do turno, EPIs, equipamentos e condições físicas.",
    example:
      "Ex: Equipe unida e fábrica bem organizada com EPIs em dia, mas a cobrança de meta na alta temporada pesa.",
    required: false,
    allowSkip: true,
    allowsVoice: true,
  },
  {
    key: "leadership_growth",
    workflowState: "collecting_leadership",
    category: "leadership",
    title: "Como atua a liderança e quais são as chances de crescimento?",
    explanation:
      "Relate a comunicação com a gestão, transparência nos feedbacks e oportunidades de promoção — sem citar nomes de pessoas.",
    example:
      "Ex: Supervisão acessível para dúvidas técnicas, porém plano de carreira pouco claro para promoção interna.",
    required: false,
    allowSkip: true,
    allowsVoice: true,
  },
  {
    key: "positive_points",
    workflowState: "collecting_positive_points",
    category: "positive_points",
    title: "O que você destacaria como principais pontos positivos?",
    explanation:
      "Resuma o que realmente funcionava bem. Caso prefira não opinar, marque a opção equivalente ou pule.",
    example:
      "Ex: Estabilidade, benefícios completos e respeito ao horário de saída.",
    required: false,
    allowSkip: true,
    allowsVoice: true,
  },
  {
    key: "negative_points",
    workflowState: "collecting_negative_points",
    category: "negative_points",
    title: "Quais pontos precisam de atenção ou melhoria?",
    explanation:
      "Compartilhe desafios reais mantendo respeito e conformidade legal (sem ofensa pessoal nem nomes próprios).",
    example:
      "Ex: Falta comunicação clara sobre critérios de aumento salarial e sobrecarga em fechamentos.",
    required: false,
    allowSkip: true,
    allowsVoice: true,
  },
];

export const SALARY_GUIDED_STEPS: InterviewStepDefinition[] = [
  {
    key: "company",
    workflowState: "identifying_company",
    category: "general_experience",
    title: "Para qual empresa você está informando o salário?",
    explanation: "Associe o relato salarial à empresa correta para manter estatísticas confiáveis.",
    example: "Ex: Schulz S.A. ou cadastrar empresa provisória.",
    required: true,
    allowSkip: false,
    allowsVoice: false,
  },
  {
    key: "salary_role",
    workflowState: "identifying_role",
    category: "general_experience",
    title: "Qual cargo, senioridade, regime e modelo de trabalho?",
    explanation: "Você pode preencher os seletores ou contar em áudio/texto para organização automática.",
    example: "Ex: Analista Financeiro Pleno, regime CLT em modelo híbrido.",
    required: true,
    allowSkip: false,
    allowsVoice: true,
  },
  {
    key: "salary_values",
    workflowState: "collecting_compensation",
    category: "compensation",
    title: "Qual o salário mensal, bônus/PLR e pacote de benefícios?",
    explanation: "Informe o valor bruto mensal e os benefícios recebidos no cargo.",
    example: "Ex: Salário de R$ 5.200 mensais, PLR anual de R$ 6.000, VR e plano odontológico.",
    required: true,
    allowSkip: false,
    allowsVoice: true,
  },
];

export const INTERVIEW_HIRING_GUIDED_STEPS: InterviewStepDefinition[] = [
  {
    key: "company",
    workflowState: "identifying_company",
    category: "general_experience",
    title: "Em qual empresa foi o processo seletivo?",
    explanation: "Escolha a empresa onde você participou da seleção ou entrevista.",
    example: "Ex: Tigre S.A.",
    required: true,
    allowSkip: false,
    allowsVoice: false,
  },
  {
    key: "interview_role",
    workflowState: "identifying_role",
    category: "general_experience",
    title: "Qual era a vaga, duração e resultado da seleção?",
    explanation: "Informe o cargo disputado, quantas semanas durou e se houve proposta.",
    example: "Ex: Vaga de Desenvolvedor Júnior, durou 3 semanas, recebi e aceitei a proposta.",
    required: true,
    allowSkip: false,
    allowsVoice: true,
  },
  {
    key: "interview_stages_advice",
    workflowState: "collecting_experience",
    category: "additional_comments",
    title: "Como foram as etapas, perguntas feitas e dicas para candidatos?",
    explanation: "Descreva as fases (RH, teste técnico, gestão), perguntas marcantes e recomendações.",
    example:
      "Ex: Teve triagem com RH e entrevista técnica com o time. Perguntaram sobre trabalho em equipe e prazos.",
    required: true,
    allowSkip: false,
    allowsVoice: true,
  },
];

export interface FollowUpBudgetConfig {
  maxPerCategory: number;
  maxTotal: number;
}

export const DEFAULT_FOLLOWUP_LIMITS: FollowUpBudgetConfig = {
  maxPerCategory: 2,
  maxTotal: 8,
};

export class InterviewFlowService {
  static getStepsForContributionType(type: ContributionKind): InterviewStepDefinition[] {
    switch (type) {
      case "salary":
        return SALARY_GUIDED_STEPS;
      case "interview":
        return INTERVIEW_HIRING_GUIDED_STEPS;
      default:
        return REVIEW_GUIDED_STEPS;
    }
  }

  static computeCompletionPercentage(session: Pick<InterviewSession, "contributionType" | "answers" | "skippedQuestionKeys" | "status">): number {
    if (session.status === "submitted") return 100;
    const steps = this.getStepsForContributionType(session.contributionType);
    if (steps.length === 0) return 0;

    let completed = 0;
    for (const step of steps) {
      const answer = session.answers[step.key];
      const isSkipped = session.skippedQuestionKeys.includes(step.key);
      if ((answer && answer.editedText.trim().length > 0) || isSkipped) {
        completed += 1;
      }
    }

    const baseRatio = completed / steps.length;
    if (session.status === "reviewing") return Math.max(85, Math.round(baseRatio * 100));
    return Math.min(95, Math.round(baseRatio * 100));
  }

  static canAskFollowUp(
    session: Pick<
      InterviewSession,
      "followUpCountsByCategory" | "totalFollowUpsAsked" | "skippedQuestionKeys" | "askedFollowUpQuestions"
    >,
    question: InterviewFollowUpQuestion,
    limits: FollowUpBudgetConfig = DEFAULT_FOLLOWUP_LIMITS
  ): boolean {
    if (session.totalFollowUpsAsked >= limits.maxTotal) return false;
    const catCount = Number(session.followUpCountsByCategory[question.target_category] || 0);
    if (catCount >= limits.maxPerCategory) return false;

    // Se a categoria ou questão já foi pulada, não insistir
    if (session.skippedQuestionKeys.includes(question.target_category)) return false;

    const normNew = question.question.trim().toLowerCase();
    return !session.askedFollowUpQuestions.some(
      (existing) => existing.trim().toLowerCase() === normNew
    );
  }

  static selectNextFollowUps(
    session: InterviewSession,
    candidates: InterviewFollowUpQuestion[],
    limits: FollowUpBudgetConfig = DEFAULT_FOLLOWUP_LIMITS
  ): InterviewFollowUpQuestion[] {
    const selected: InterviewFollowUpQuestion[] = [];
    const simCounts = { ...session.followUpCountsByCategory };
    let simTotal = session.totalFollowUpsAsked;
    const simAsked = [...session.askedFollowUpQuestions];

    for (const q of candidates) {
      if (
        this.canAskFollowUp(
          {
            followUpCountsByCategory: simCounts,
            totalFollowUpsAsked: simTotal,
            skippedQuestionKeys: session.skippedQuestionKeys,
            askedFollowUpQuestions: simAsked,
          },
          q,
          limits
        )
      ) {
        selected.push(q);
        simCounts[q.target_category] = Number(simCounts[q.target_category] || 0) + 1;
        simTotal += 1;
        simAsked.push(q.question);
      }
    }

    return selected;
  }

  /**
   * Mapeia informações extraídas pelo Gemini para os campos do Empregômetro sem fabricar notas
   * nem sobrescrever campos já preenchidos explicitamente pelo trabalhador.
   */
  static mergeInterpretationIntoDraft(
    draft: InterviewDraftPayload,
    interpretation: InterviewInterpretationResult,
    contributionType: ContributionKind
  ): InterviewDraftPayload {
    const next: InterviewDraftPayload = { ...draft };
    const sf = interpretation.structured_fields;

    if (sf) {
      if (contributionType === "review") {
        if (!next.userRole.trim() && sf.role) next.userRole = sf.role.slice(0, 120);
        if (!next.department.trim() && sf.department) next.department = sf.department.slice(0, 100);
        if (sf.employeeStatus && next.employeeStatus === "current") {
          next.employeeStatus = sf.employeeStatus;
        }
        if (sf.contractType) next.contractType = sf.contractType;
        if (!next.workShift && sf.workShift) next.workShift = sf.workShift;
        if (sf.workYears) next.workYears = sf.workYears;

        if (sf.pros_summary && !next.prosOptOut) {
          next.pros = next.pros.trim()
            ? next.pros.includes(sf.pros_summary)
              ? next.pros
              : `${next.pros.trim()} ${sf.pros_summary}`.slice(0, 2500)
            : sf.pros_summary.slice(0, 2500);
        }
        if (sf.cons_summary && !next.consOptOut) {
          next.cons = next.cons.trim()
            ? next.cons.includes(sf.cons_summary)
              ? next.cons
              : `${next.cons.trim()} ${sf.cons_summary}`.slice(0, 2500)
            : sf.cons_summary.slice(0, 2500);
        }
        if (sf.additional_comments) {
          next.freeComment = next.freeComment.trim()
            ? next.freeComment.includes(sf.additional_comments)
              ? next.freeComment
              : `${next.freeComment.trim()} ${sf.additional_comments}`.slice(0, 2500)
            : sf.additional_comments.slice(0, 2500);
        }
      } else if (contributionType === "salary") {
        if (!next.salRole.trim() && sf.role) next.salRole = sf.role.slice(0, 120);
        if (sf.seniority) next.salSeniority = sf.seniority;
        if (sf.contractType) next.salContract = sf.contractType;
        if (sf.workModel) next.salWorkModel = sf.workModel;
        if (sf.monthlySalary && sf.monthlySalary >= 300) {
          next.salMonthly = Math.round(sf.monthlySalary);
        }
        if (sf.yearlyBonus && sf.yearlyBonus > 0) {
          next.salYearlyBonus = Math.round(sf.yearlyBonus);
        }
        if (sf.benefits && sf.benefits.length > 0) {
          const merged = new Set([...next.selectedBenefits, ...sf.benefits]);
          next.selectedBenefits = Array.from(merged).slice(0, 15);
        }
      } else if (contributionType === "interview") {
        if (!next.intRole.trim() && sf.role) next.intRole = sf.role.slice(0, 120);
        if (sf.interview_experience) next.intExperience = sf.interview_experience;
        if (sf.interview_difficulty) next.intDifficulty = sf.interview_difficulty;
        if (sf.interview_got_offer) next.intGotOffer = sf.interview_got_offer;
        if (sf.interview_duration_weeks) {
          next.intDurationWeeks = Math.max(1, Math.min(52, Math.round(sf.interview_duration_weeks)));
        }
        if (sf.interview_stages && sf.interview_stages.length > 0) {
          next.intStages = sf.interview_stages.join(", ");
        }
        if (sf.interview_questions && sf.interview_questions.length > 0) {
          if (!next.intQuestion1.trim() && sf.interview_questions[0]) {
            next.intQuestion1 = sf.interview_questions[0].slice(0, 400);
          }
          if (!next.intQuestion2.trim() && sf.interview_questions[1]) {
            next.intQuestion2 = sf.interview_questions[1].slice(0, 400);
          }
        }
        if (!next.intAdvice.trim() && sf.interview_advice) {
          next.intAdvice = sf.interview_advice.slice(0, 2000);
        }
      }
    }

    // Fallback seguro usando identified_topics se structured_fields não preencheu pros/cons
    if (contributionType === "review") {
      const posTopics = interpretation.identified_topics
        .filter((t) =>
          ["positive_points", "benefits"].includes(t.category)
        )
        .map((t) => t.normalized_information);
      if (!next.pros.trim() && !next.prosOptOut && posTopics.length > 0) {
        next.pros = posTopics.join(" ").slice(0, 2500);
      }

      const negTopics = interpretation.identified_topics
        .filter((t) => t.category === "negative_points")
        .map((t) => t.normalized_information);
      if (!next.cons.trim() && !next.consOptOut && negTopics.length > 0) {
        next.cons = negTopics.join(" ").slice(0, 2500);
      }

      if (!next.title.trim()) {
        const roleLabel = next.userRole.trim() || "Relato profissional";
        if (next.pros.trim().length >= 10) {
          next.title = `${roleLabel} — experiência registrada`.slice(0, 180);
        }
      }
    }

    return next;
  }

  static buildCompactContextSummary(session: InterviewSession): string {
    const parts: string[] = [];
    if (session.draftPayload.userRole) parts.push(`Cargo: ${session.draftPayload.userRole}`);
    if (session.draftPayload.department) parts.push(`Setor: ${session.draftPayload.department}`);
    for (const topic of session.identifiedTopics.slice(-6)) {
      parts.push(`[${topic.category}] ${topic.normalized_information}`);
    }
    return parts.join(" | ").slice(0, 1200);
  }
}
