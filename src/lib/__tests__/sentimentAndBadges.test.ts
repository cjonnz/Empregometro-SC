import { describe, it, expect } from "vitest";
import {
  analyzeCompanyTextSentiment,
  analyzeReviewTextSentiment,
} from "../sentimentAnalysis";
import {
  buildContributorIndex,
  getNextTierTarget,
  resolveContributionTier,
} from "../contributorBadges";
import type { Review, ReviewReply, SalaryReport, InterviewReport, User } from "../../types";

function makeReview(overrides: Partial<Review>): Review {
  return {
    id: "rev-1",
    companyId: "comp-1",
    companyName: "Empresa Teste",
    userId: "user-1",
    userRole: "Analista",
    department: "Tecnologia / TI",
    employeeStatus: "current",
    contractType: "CLT",
    workSchedule: "5x2",
    workShift: "Diurno / Comercial",
    workYears: "1 a 2 anos",
    experienceYear: 2026,
    generalRating: 3,
    categoryRatings: {
      salario: 3,
      beneficios: 3,
      ambiente: 3,
      lideranca: 3,
      crescimento: 3,
      seguranca: 3,
    },
    title: "Relato",
    pros: "Ambiente organizado",
    cons: "Burocracia moderada",
    helpfulCount: 0,
    unhelpfulCount: 0,
    reportsCount: 0,
    status: "approved",
    createdAt: "2026-04-01T00:00:00Z",
    userDisplayName: "A*** B***",
    ...overrides,
  };
}

describe("Portuguese Sentiment Analysis Engine", () => {
  it("classifies positive, neutral, and negative reviews accurately including PT-BR negations", () => {
    const positiveReview = makeReview({
      id: "r-pos",
      generalRating: 5,
      title: "Excelente cultura e ambiente saudável",
      pros: "Ótima gestão, muito respeito e sem microgerenciamento na equipe.",
      cons: "Prefiro não opinar",
      consOptOut: true,
    });

    const negativeReview = makeReview({
      id: "r-neg",
      generalRating: 1,
      title: "Ambiente tóxico e desorganização",
      pros: "Prefiro não opinar",
      prosOptOut: true,
      cons: "Assédio, pressão excessiva e falta de transparência na liderança.",
    });

    const neutralReview = makeReview({
      id: "r-neu",
      generalRating: 3,
      title: "Rotina padrão no escritório",
      pros: "Pagamento em dia e fretado.",
      cons: "Processo lento para aprovações.",
    });

    const posResult = analyzeReviewTextSentiment(positiveReview);
    const negResult = analyzeReviewTextSentiment(negativeReview);
    const neuResult = analyzeReviewTextSentiment(neutralReview);

    expect(posResult.polarity).toBe("positive");
    expect(posResult.matchedPositive).toContain("sem microgerenciamento");
    expect(negResult.polarity).toBe("negative");
    expect(negResult.matchedNegative).toContain("falta de transparência");
    expect(neuResult.polarity).toBe("neutral");

    const summary = analyzeCompanyTextSentiment([positiveReview, negativeReview, neutralReview]);
    expect(summary.totalAnalyzed).toBe(3);
    expect(summary.positiveCount).toBe(1);
    expect(summary.negativeCount).toBe(1);
    expect(summary.neutralCount).toBe(1);
    expect(summary.positivePct + summary.neutralPct + summary.negativePct).toBe(100);
    expect(summary.byReviewId.get("r-neg")?.polarity).toBe("negative");
  });

  it("handles empty review arrays safely", () => {
    const summary = analyzeCompanyTextSentiment([]);
    expect(summary.totalAnalyzed).toBe(0);
    expect(summary.dominantSentiment).toBe("neutral");
    expect(summary.polarityIndex).toBe(0);
  });
});

describe("Contributor Badges & Tiers Engine", () => {
  it("awards Top Avaliador, tier upgrades, and links seed reply personas to reviewer accounts", () => {
    const reviews: Review[] = [
      makeReview({
        id: "r1",
        companyId: "comp-sc",
        userId: "usr-top",
        userDisplayName: "C*** M***",
        userRole: "Engenheira",
        helpfulCount: 28,
        freeComment: "Comentário detalhado de mais de 20 caracteres sobre o dia a dia.",
      }),
      makeReview({
        id: "r2",
        companyId: "comp-sc",
        userId: "usr-regular",
        userDisplayName: "J*** P***",
        userRole: "Operador",
        helpfulCount: 2,
      }),
    ];

    const replies: ReviewReply[] = [
      {
        id: "rep-1",
        reviewId: "r2",
        companyId: "comp-sc",
        authorUid: "seed-replier-comp-sc-1",
        userDisplayName: "C*** M***",
        userRole: "Engenheira",
        employeeStatus: "current",
        content: "Concordo com a observação sobre o turno.",
        status: "approved",
        createdAt: "2026-04-02T00:00:00Z",
      },
    ];

    const salaries: SalaryReport[] = [
      {
        id: "sal-1",
        companyId: "comp-sc",
        companyName: "Empresa Teste",
        authorUid: "usr-top",
        role: "Engenheira",
        seniority: "Sênior",
        contractType: "CLT",
        workSchedule: "5x2",
        monthlySalary: 11000,
        benefits: [],
        workModel: "Presencial",
        city: "Joinville",
        state: "SC",
        createdAt: "2026-04-02T00:00:00Z",
        userDisplayName: "C*** M***",
        helpfulCount: 3,
        status: "approved",
      },
    ];

    const interviews: InterviewReport[] = [];
    const currentUser: User = {
      id: "usr-top",
      realName: "Camila Martins",
      internalEmail: "camila@example.com",
      role: "user",
      reputationPoints: 40,
      reputationTier: "Bronze",
      reviewsCount: 1,
      helpfulVotesReceived: 10,
      isSuspended: false,
      createdAt: "2026-01-01T00:00:00Z",
      isEmailVerified: true,
      lgpdConsentVersion: "v2026.3",
      lgpdConsentDate: "2026-01-01T00:00:00Z",
      granularConsents: {
        essential: true,
        analytics: false,
        benchmarkSharing: false,
        marketing: false,
      },
    };

    const index = buildContributorIndex({
      reviews,
      replies,
      salaries,
      interviews,
      currentUser,
    });

    const topStats = index.getForReview(reviews[0]);
    expect(topStats).not.toBeNull();
    expect(topStats?.isTopEvaluator).toBe(true);
    expect(topStats?.badges).toContain("top_evaluator");
    expect(topStats?.badges).toContain("helpful_voice");
    expect(topStats?.badges).toContain("active_debater");
    expect(topStats?.badges).toContain("salary_transparent");

    const seedLinkedReplyStats = index.getForReply(replies[0]);
    expect(seedLinkedReplyStats?.isTopEvaluator).toBe(true);
    expect(seedLinkedReplyStats?.tier).toBe(topStats?.tier);

    const regularStats = index.getForReview(reviews[1]);
    expect(regularStats?.isTopEvaluator).toBe(false);
    expect(regularStats?.tier).toBe("Bronze");
  });

  it("resolves tier progress targets cleanly across all tiers", () => {
    expect(resolveContributionTier(0)).toBe("Bronze");
    expect(resolveContributionTier(120)).toBe("Prata");
    expect(resolveContributionTier(300)).toBe("Ouro");
    expect(resolveContributionTier(650)).toBe("Embaixador");

    const silverTarget = getNextTierTarget(210);
    expect(silverTarget.currentTier).toBe("Prata");
    expect(silverTarget.nextTier).toBe("Ouro");
    expect(silverTarget.progressPct).toBe(50);

    const maxTarget = getNextTierTarget(700);
    expect(maxTarget.nextTier).toBeNull();
    expect(maxTarget.progressPct).toBe(100);
  });
});
