import {
  InterviewReport,
  ReputationTier,
  Review,
  ReviewReply,
  SalaryReport,
  User,
} from "../types";
import { normalizeLocationName } from "./companyMetrics";

export type BadgeId =
  | "top_evaluator"
  | "helpful_voice"
  | "active_debater"
  | "salary_transparent"
  | "pioneer_ambassador";

export interface BadgeDefinition {
  id: BadgeId;
  label: string;
  description: string;
  requirementHint: string;
}

export interface ContributorStats {
  authorKey: string;
  points: number;
  tier: ReputationTier;
  reviewsCount: number;
  repliesCount: number;
  salariesCount: number;
  interviewsCount: number;
  helpfulVotesReceived: number;
  isTopEvaluator: boolean;
  badges: BadgeId[];
}

export const CONTRIBUTION_TIERS: Array<{
  tier: ReputationTier;
  minPoints: number;
  nextPoints: number | null;
  label: string;
}> = [
  { tier: "Bronze", minPoints: 0, nextPoints: 120, label: "Nível Bronze" },
  { tier: "Prata", minPoints: 120, nextPoints: 300, label: "Nível Prata" },
  { tier: "Ouro", minPoints: 300, nextPoints: 650, label: "Nível Ouro" },
  { tier: "Embaixador", minPoints: 650, nextPoints: null, label: "Nível Embaixador" },
];

export const BADGE_CATALOG: BadgeDefinition[] = [
  {
    id: "top_evaluator",
    label: "Top Avaliador",
    description:
      "Selo de destaque exibido publicamente em avaliações e comentários pela qualidade e utilidade reconhecida pela comunidade.",
    requirementHint: "Publique 2+ avaliações ou alcance 24+ votos úteis / 120 pontos.",
  },
  {
    id: "helpful_voice",
    label: "Voz Útil",
    description: "Relatos que ajudaram dezenas de trabalhadores a tomar decisões de carreira.",
    requirementHint: "Receba 20 ou mais votos \"Útil\" da comunidade.",
  },
  {
    id: "active_debater",
    label: "Debatedor Ativo",
    description: "Contribui com respostas construtivas e esclarecimentos nos comentários.",
    requirementHint: "Participe com 2+ comentários ou avaliações com discussão ativa.",
  },
  {
    id: "salary_transparent",
    label: "Transparência Salarial",
    description: "Ajuda a tornar a remuneração e processos seletivos mais claros no Brasil.",
    requirementHint: "Envie ao menos 1 dado salarial ou relato de entrevista.",
  },
  {
    id: "pioneer_ambassador",
    label: "Embaixador da Comunidade",
    description: "Contribuidor recorrente com alto impacto em múltiplas frentes.",
    requirementHint: "Alcance o Nível Ouro (300+ pts) ou Embaixador.",
  },
];

export function resolveContributionTier(points: number): ReputationTier {
  if (points >= 650) return "Embaixador";
  if (points >= 300) return "Ouro";
  if (points >= 120) return "Prata";
  return "Bronze";
}

export function getNextTierTarget(points: number): {
  currentTier: ReputationTier;
  nextTier: ReputationTier | null;
  nextPoints: number | null;
  progressPct: number;
} {
  const currentTier = resolveContributionTier(points);
  const idx = CONTRIBUTION_TIERS.findIndex((t) => t.tier === currentTier);
  const entry = CONTRIBUTION_TIERS[Math.max(0, idx)];
  const nextEntry = idx >= 0 && idx + 1 < CONTRIBUTION_TIERS.length ? CONTRIBUTION_TIERS[idx + 1] : null;
  if (!nextEntry || entry.nextPoints === null) {
    return { currentTier, nextTier: null, nextPoints: null, progressPct: 100 };
  }
  const span = Math.max(1, entry.nextPoints - entry.minPoints);
  const progressPct = Math.min(
    100,
    Math.max(4, Math.round(((points - entry.minPoints) / span) * 100))
  );
  return {
    currentTier,
    nextTier: nextEntry.tier,
    nextPoints: entry.nextPoints,
    progressPct,
  };
}

function buildPersonaKey(companyId: string, displayName?: string, role?: string): string | null {
  const cleanName = normalizeLocationName(displayName || "");
  const cleanRole = normalizeLocationName(role || "");
  if (!companyId || !cleanName || !cleanRole) return null;
  return `${companyId}::${cleanName}::${cleanRole}`;
}

export interface ContributorIndex {
  byAuthorId: Map<string, ContributorStats>;
  byPersonaKey: Map<string, ContributorStats>;
  getForReview: (review: Review) => ContributorStats | null;
  getForReply: (reply: ReviewReply) => ContributorStats | null;
  getForUser: (user: User) => ContributorStats;
}

interface RawBucket {
  authorKey: string;
  reviewsCount: number;
  detailedReviewsCount: number;
  repliesCount: number;
  salariesCount: number;
  interviewsCount: number;
  helpfulVotesReceived: number;
  explicitPoints: number;
}

function finalizeBucket(bucket: RawBucket): ContributorStats {
  const activityPoints =
    bucket.reviewsCount * 35 +
    bucket.detailedReviewsCount * 10 +
    bucket.repliesCount * 15 +
    bucket.salariesCount * 25 +
    bucket.interviewsCount * 25 +
    bucket.helpfulVotesReceived * 5;

  const points = Math.max(bucket.explicitPoints, activityPoints);
  const tier = resolveContributionTier(points);

  const isTopEvaluator =
    bucket.helpfulVotesReceived >= 24 ||
    bucket.reviewsCount >= 2 ||
    (bucket.reviewsCount >= 1 && bucket.repliesCount >= 1 && bucket.helpfulVotesReceived >= 12) ||
    points >= 120 ||
    tier !== "Bronze";

  const badges: BadgeId[] = [];
  if (isTopEvaluator) badges.push("top_evaluator");
  if (bucket.helpfulVotesReceived >= 20) badges.push("helpful_voice");
  if (bucket.repliesCount >= 2 || (bucket.reviewsCount >= 1 && bucket.repliesCount >= 1)) {
    badges.push("active_debater");
  }
  if (bucket.salariesCount >= 1 || bucket.interviewsCount >= 1) {
    badges.push("salary_transparent");
  }
  if (tier === "Ouro" || tier === "Embaixador") {
    badges.push("pioneer_ambassador");
  }

  return {
    authorKey: bucket.authorKey,
    points,
    tier,
    reviewsCount: bucket.reviewsCount,
    repliesCount: bucket.repliesCount,
    salariesCount: bucket.salariesCount,
    interviewsCount: bucket.interviewsCount,
    helpfulVotesReceived: bucket.helpfulVotesReceived,
    isTopEvaluator,
    badges,
  };
}

export function buildContributorIndex(input: {
  reviews?: Review[];
  replies?: ReviewReply[];
  salaries?: SalaryReport[];
  interviews?: InterviewReport[];
  currentUser?: User | null;
}): ContributorIndex {
  const buckets = new Map<string, RawBucket>();
  const personaOwnerMap = new Map<string, string>();

  const ensureBucket = (key: string): RawBucket => {
    const existing = buckets.get(key);
    if (existing) return existing;
    const created: RawBucket = {
      authorKey: key,
      reviewsCount: 0,
      detailedReviewsCount: 0,
      repliesCount: 0,
      salariesCount: 0,
      interviewsCount: 0,
      helpfulVotesReceived: 0,
      explicitPoints: 0,
    };
    buckets.set(key, created);
    return created;
  };

  for (const r of input.reviews || []) {
    if (r.isSimulated || r.excludedFromMetrics) continue;
    if (r.status && r.status !== "approved") continue;
    const uid = r.userId || "anon";
    const b = ensureBucket(uid);
    b.reviewsCount += 1;
    if (r.freeComment && r.freeComment.trim().length >= 20) {
      b.detailedReviewsCount += 1;
    }
    b.helpfulVotesReceived += Number(r.helpfulCount || 0);

    const personaKey = buildPersonaKey(r.companyId, r.userDisplayName, r.userRole);
    if (personaKey && !personaOwnerMap.has(personaKey)) {
      personaOwnerMap.set(personaKey, uid);
    }
  }

  for (const rep of input.replies || []) {
    if (rep.status && rep.status !== "approved") continue;
    const personaKey = buildPersonaKey(rep.companyId, rep.userDisplayName, rep.userRole);
    const resolvedKey =
      rep.authorUid.startsWith("seed-replier-") && personaKey && personaOwnerMap.has(personaKey)
        ? personaOwnerMap.get(personaKey)!
        : rep.authorUid;
    const b = ensureBucket(resolvedKey);
    b.repliesCount += 1;
  }

  for (const sal of input.salaries || []) {
    if (sal.status && sal.status !== "approved") continue;
    if (!sal.authorUid) continue;
    const b = ensureBucket(sal.authorUid);
    b.salariesCount += 1;
    b.helpfulVotesReceived += Number(sal.helpfulCount || 0);
  }

  for (const iv of input.interviews || []) {
    if (iv.status && iv.status !== "approved") continue;
    if (!iv.authorUid) continue;
    const b = ensureBucket(iv.authorUid);
    b.interviewsCount += 1;
    b.helpfulVotesReceived += Number(iv.helpfulCount || 0);
  }

  if (input.currentUser) {
    const b = ensureBucket(input.currentUser.id);
    b.explicitPoints = Math.max(b.explicitPoints, Number(input.currentUser.reputationPoints || 0));
    b.reviewsCount = Math.max(b.reviewsCount, Number(input.currentUser.reviewsCount || 0));
    b.helpfulVotesReceived = Math.max(
      b.helpfulVotesReceived,
      Number(input.currentUser.helpfulVotesReceived || 0)
    );
  }

  const byAuthorId = new Map<string, ContributorStats>();
  for (const [key, b] of buckets.entries()) {
    byAuthorId.set(key, finalizeBucket(b));
  }

  const byPersonaKey = new Map<string, ContributorStats>();
  for (const [pKey, uid] of personaOwnerMap.entries()) {
    const stats = byAuthorId.get(uid);
    if (stats) byPersonaKey.set(pKey, stats);
  }

  return {
    byAuthorId,
    byPersonaKey,
    getForReview: (review: Review) => {
      if (review.userId && byAuthorId.has(review.userId)) {
        return byAuthorId.get(review.userId)!;
      }
      const pKey = buildPersonaKey(review.companyId, review.userDisplayName, review.userRole);
      if (pKey && byPersonaKey.has(pKey)) return byPersonaKey.get(pKey)!;
      return null;
    },
    getForReply: (reply: ReviewReply) => {
      if (reply.authorUid && byAuthorId.has(reply.authorUid)) {
        return byAuthorId.get(reply.authorUid)!;
      }
      const pKey = buildPersonaKey(reply.companyId, reply.userDisplayName, reply.userRole);
      if (pKey && byPersonaKey.has(pKey)) return byPersonaKey.get(pKey)!;
      return null;
    },
    getForUser: (user: User) => {
      const found = byAuthorId.get(user.id);
      if (found) return found;
      return finalizeBucket({
        authorKey: user.id,
        reviewsCount: Number(user.reviewsCount || 0),
        detailedReviewsCount: 0,
        repliesCount: 0,
        salariesCount: 0,
        interviewsCount: 0,
        helpfulVotesReceived: Number(user.helpfulVotesReceived || 0),
        explicitPoints: Number(user.reputationPoints || 0),
      });
    },
  };
}
