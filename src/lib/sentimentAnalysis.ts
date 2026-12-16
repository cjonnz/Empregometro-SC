import { Review } from "../types";

export type SentimentPolarity = "positive" | "neutral" | "negative";

export interface SentimentTermCount {
  term: string;
  count: number;
}

export interface ReviewSentimentResult {
  reviewId: string;
  polarity: SentimentPolarity;
  score: number;
  matchedPositive: string[];
  matchedNegative: string[];
}

export interface CompanySentimentSummary {
  totalAnalyzed: number;
  positiveCount: number;
  neutralCount: number;
  negativeCount: number;
  positivePct: number;
  neutralPct: number;
  negativePct: number;
  dominantSentiment: SentimentPolarity;
  polarityIndex: number; // -100 to +100
  topPositiveTerms: SentimentTermCount[];
  topNegativeTerms: SentimentTermCount[];
  byReviewId: Map<string, ReviewSentimentResult>;
}

interface LexiconEntry {
  stem: string;
  label: string;
  weight: number;
}

const POSITIVE_LEXICON: LexiconEntry[] = [
  { stem: "excelente", label: "excelente", weight: 2.0 },
  { stem: "otimo", label: "ótimo", weight: 1.8 },
  { stem: "otima", label: "ótima", weight: 1.8 },
  { stem: "maravilh", label: "maravilhoso", weight: 1.9 },
  { stem: "incrivel", label: "incrível", weight: 1.8 },
  { stem: "recomendo", label: "recomendo", weight: 1.6 },
  { stem: "acolhedor", label: "acolhedor", weight: 1.5 },
  { stem: "transparente", label: "transparente", weight: 1.4 },
  { stem: "transparencia", label: "transparência", weight: 1.4 },
  { stem: "organizado", label: "organizado", weight: 1.3 },
  { stem: "organizada", label: "organizada", weight: 1.3 },
  { stem: "autonomia", label: "autonomia", weight: 1.4 },
  { stem: "equilibrio", label: "equilíbrio", weight: 1.5 },
  { stem: "respeito", label: "respeito", weight: 1.5 },
  { stem: "respeit", label: "respeito", weight: 1.3 },
  { stem: "crescimento", label: "crescimento", weight: 1.3 },
  { stem: "oportunidade", label: "oportunidade", weight: 1.2 },
  { stem: "competitivo", label: "salário competitivo", weight: 1.3 },
  { stem: "competitiva", label: "competitiva", weight: 1.2 },
  { stem: "justo", label: "justo", weight: 1.2 },
  { stem: "justa", label: "justa", weight: 1.2 },
  { stem: "seguro", label: "ambiente seguro", weight: 1.3 },
  { stem: "seguranca", label: "segurança", weight: 1.1 },
  { stem: "mentoria", label: "mentoria", weight: 1.3 },
  { stem: "reconhecimento", label: "reconhecimento", weight: 1.5 },
  { stem: "reconhece", label: "reconhecimento", weight: 1.4 },
  { stem: "saudavel", label: "ambiente saudável", weight: 1.6 },
  { stem: "colaborativ", label: "colaborativo", weight: 1.4 },
  { stem: "parceria", label: "parceria", weight: 1.2 },
  { stem: "estabilidade", label: "estabilidade", weight: 1.3 },
  { stem: "humanizad", label: "humanizado", weight: 1.6 },
  { stem: "completo", label: "benefícios completos", weight: 1.1 },
  { stem: "completos", label: "benefícios completos", weight: 1.1 },
  { stem: "pontual", label: "pontual", weight: 1.1 },
  { stem: "em dia", label: "pagamento em dia", weight: 1.0 },
  { stem: "valoriza", label: "valorização", weight: 1.5 },
  { stem: "evolucao", label: "evolução", weight: 1.3 },
  { stem: "flexivel", label: "flexível", weight: 1.3 },
  { stem: "confianca", label: "confiança", weight: 1.4 },
  { stem: "harmonia", label: "harmonia", weight: 1.5 },
  { stem: "satisfatorio", label: "satisfatório", weight: 1.2 },
  { stem: "cordial", label: "clima cordial", weight: 1.3 },
  { stem: "madur", label: "times maduros", weight: 1.2 },
  { stem: "construtivo", label: "construtivo", weight: 1.3 },
  { stem: "construtiva", label: "construtivo", weight: 1.3 },
  { stem: "bom ambiente", label: "bom ambiente", weight: 1.5 },
  { stem: "boa gestao", label: "boa gestão", weight: 1.6 },
  { stem: "boa lideranca", label: "boa liderança", weight: 1.6 },
  { stem: "solido", label: "sólido", weight: 1.2 },
  { stem: "solida", label: "sólida", weight: 1.2 },
  { stem: "solidos", label: "sólidos", weight: 1.2 },
  { stem: "melhor", label: "melhores práticas", weight: 1.1 },
  { stem: "referencia", label: "referência", weight: 1.3 },
  { stem: "incentiv", label: "incentivo", weight: 1.3 },
  { stem: "moderna", label: "moderna", weight: 1.1 },
  { stem: "moderno", label: "moderno", weight: 1.1 },
  { stem: "tranquilo", label: "clima tranquilo", weight: 1.3 },
  { stem: "efetivacao", label: "efetivação", weight: 1.2 },
  { stem: "agradavel", label: "agradável", weight: 1.5 },
  { stem: "satisfeit", label: "satisfeito", weight: 1.5 },
  { stem: "apoio", label: "apoio", weight: 1.2 },
];

const NEGATIVE_LEXICON: LexiconEntry[] = [
  { stem: "pessimo", label: "péssimo", weight: 2.2 },
  { stem: "pessima", label: "péssima", weight: 2.2 },
  { stem: "horrivel", label: "horrível", weight: 2.2 },
  { stem: "terrivel", label: "terrível", weight: 2.1 },
  { stem: "toxico", label: "tóxico", weight: 2.1 },
  { stem: "toxica", label: "tóxica", weight: 2.1 },
  { stem: "abusiv", label: "abusivo", weight: 2.1 },
  { stem: "assedio", label: "assédio", weight: 2.3 },
  { stem: "pressao", label: "pressão", weight: 1.6 },
  { stem: "cobranca", label: "cobrança", weight: 1.5 },
  { stem: "excessiv", label: "excessiva", weight: 1.5 },
  { stem: "desorganiz", label: "desorganização", weight: 1.6 },
  { stem: "caos", label: "caos", weight: 1.8 },
  { stem: "caotico", label: "caótico", weight: 1.8 },
  { stem: "desrespeit", label: "desrespeito", weight: 2.0 },
  { stem: "sobrecarg", label: "sobrecarga", weight: 1.7 },
  { stem: "esgotamento", label: "esgotamento", weight: 1.9 },
  { stem: "burnout", label: "burnout", weight: 2.1 },
  { stem: "estresse", label: "estresse", weight: 1.5 },
  { stem: "estressante", label: "estressante", weight: 1.6 },
  { stem: "humilh", label: "humilhação", weight: 2.2 },
  { stem: "favoritismo", label: "favoritismo", weight: 1.6 },
  { stem: "panelinha", label: "panelinha", weight: 1.6 },
  { stem: "atraso", label: "atraso", weight: 1.5 },
  { stem: "defasad", label: "salário defasado", weight: 1.6 },
  { stem: "precari", label: "precário", weight: 1.8 },
  { stem: "insalubre", label: "insalubre", weight: 2.0 },
  { stem: "perigoso", label: "perigoso", weight: 1.7 },
  { stem: "rotatividade", label: "alta rotatividade", weight: 1.6 },
  { stem: "turnover", label: "turnover alto", weight: 1.6 },
  { stem: "ameaca", label: "ameaça", weight: 1.9 },
  { stem: "desvaloriz", label: "desvalorização", weight: 1.7 },
  { stem: "fofoca", label: "fofoca", weight: 1.4 },
  { stem: "microgerenciamento", label: "microgerenciamento", weight: 1.6 },
  { stem: "impossivel", label: "impossível", weight: 1.5 },
  { stem: "irreal", label: "meta irreal", weight: 1.7 },
  { stem: "irreais", label: "metas irreais", weight: 1.7 },
  { stem: "autoritari", label: "autoritário", weight: 1.8 },
  { stem: "desprepar", label: "gestão despreparada", weight: 1.7 },
  { stem: "estagnad", label: "estagnado", weight: 1.5 },
  { stem: "decepcionante", label: "decepcionante", weight: 1.7 },
  { stem: "frustrante", label: "frustrante", weight: 1.7 },
  { stem: "desmotiv", label: "desmotivador", weight: 1.6 },
  { stem: "ruim", label: "ruim", weight: 1.6 },
  { stem: "ruins", label: "ruins", weight: 1.6 },
  { stem: "pior", label: "pior", weight: 1.7 },
  { stem: "lento", label: "processo lento", weight: 1.1 },
  { stem: "burocracia", label: "burocracia", weight: 1.2 },
  { stem: "atrito", label: "atrito", weight: 1.3 },
  { stem: "limitad", label: "crescimento limitado", weight: 1.1 },
  { stem: "desgaste", label: "desgaste", weight: 1.5 },
  { stem: "exausto", label: "exaustão", weight: 1.7 },
  { stem: "exaustiv", label: "exaustivo", weight: 1.7 },
  { stem: "insuficiente", label: "insuficiente", weight: 1.4 },
  { stem: "descaso", label: "descaso", weight: 1.9 },
  { stem: "negligenc", label: "negligência", weight: 1.9 },
  { stem: "conflito", label: "conflito", weight: 1.4 },
  { stem: "critica", label: "crítica", weight: 1.4 },
  { stem: "falha", label: "falhas", weight: 1.3 },
];

const NEGATION_TOKENS = new Set([
  "nao",
  "sem",
  "nem",
  "nunca",
  "jamais",
  "zero",
  "nenhum",
  "nenhuma",
  "falta",
  "faltam",
  "faltava",
  "pouco",
  "pouca",
  "poucos",
  "poucas",
  "dificil",
]);

const INTENSIFIER_TOKENS = new Set([
  "muito",
  "muita",
  "muitos",
  "muitas",
  "extremamente",
  "bastante",
  "totalmente",
  "completamente",
  "demais",
  "super",
  "altamente",
]);

function normalizeTextForNlp(raw: string): string {
  return (raw || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

interface TextSegmentScore {
  netScore: number;
  positiveHits: string[];
  negativeHits: string[];
}

function scoreNormalizedSegment(rawText: string, segmentMultiplier: number): TextSegmentScore {
  const clean = normalizeTextForNlp(rawText);
  if (!clean) return { netScore: 0, positiveHits: [], negativeHits: [] };

  const tokens = clean.split(" ");
  let net = 0;
  const positiveHits: string[] = [];
  const negativeHits: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const bigram = i + 1 < tokens.length ? `${tok} ${tokens[i + 1]}` : "";

    // Inspect window of previous 2 tokens for negation / intensification
    const prev1 = i >= 1 ? tokens[i - 1] : "";
    const prev2 = i >= 2 ? tokens[i - 2] : "";
    const isNegated = NEGATION_TOKENS.has(prev1) || NEGATION_TOKENS.has(prev2);
    const isIntensified = INTENSIFIER_TOKENS.has(prev1);
    const factor = segmentMultiplier * (isIntensified ? 1.35 : 1.0);

    let matchedPos: LexiconEntry | undefined;
    for (const entry of POSITIVE_LEXICON) {
      if (entry.stem.includes(" ")) {
        if (bigram === entry.stem) {
          matchedPos = entry;
          break;
        }
      } else if (tok.startsWith(entry.stem)) {
        matchedPos = entry;
        break;
      }
    }

    if (matchedPos) {
      if (isNegated) {
        net -= matchedPos.weight * 0.9 * factor;
        negativeHits.push(`falta de ${matchedPos.label}`);
      } else {
        net += matchedPos.weight * factor;
        positiveHits.push(matchedPos.label);
      }
      continue;
    }

    let matchedNeg: LexiconEntry | undefined;
    for (const entry of NEGATIVE_LEXICON) {
      if (entry.stem.includes(" ")) {
        if (bigram === entry.stem) {
          matchedNeg = entry;
          break;
        }
      } else if (tok.startsWith(entry.stem)) {
        matchedNeg = entry;
        break;
      }
    }

    if (matchedNeg) {
      if (isNegated) {
        // e.g. "sem microgerenciamento", "não há atraso", "sem burocracia"
        net += matchedNeg.weight * 0.85 * factor;
        positiveHits.push(`sem ${matchedNeg.label}`);
      } else {
        net -= matchedNeg.weight * factor;
        negativeHits.push(matchedNeg.label);
      }
    }
  }

  return { netScore: net, positiveHits, negativeHits };
}

export function analyzeReviewTextSentiment(review: Review): ReviewSentimentResult {
  const titleScore = scoreNormalizedSegment(review.title || "", 1.5);
  const prosIsOptOut = Boolean(review.prosOptOut || review.pros === "Prefiro não opinar");
  const consIsOptOut = Boolean(review.consOptOut || review.cons === "Prefiro não opinar");

  const prosScore = prosIsOptOut
    ? { netScore: 0, positiveHits: [], negativeHits: [] }
    : scoreNormalizedSegment(review.pros || "", 1.0);

  const consScore = consIsOptOut
    ? { netScore: 0, positiveHits: [], negativeHits: [] }
    : scoreNormalizedSegment(review.cons || "", 1.05);

  const freeScore = scoreNormalizedSegment(review.freeComment || "", 1.2);

  // Structural context: if pros text exists without negative words inside pros, small baseline positive signal;
  // conversely if cons is substantially longer & filled with friction words, cons pulls harder.
  let netScore =
    titleScore.netScore +
    prosScore.netScore +
    consScore.netScore +
    freeScore.netScore;

  // When a review is explicitly opt-out on one side, reflect textual imbalance slightly
  if (prosIsOptOut && !consIsOptOut && (review.cons || "").trim().length >= 25) {
    netScore -= 1.2;
  } else if (consIsOptOut && !prosIsOptOut && (review.pros || "").trim().length >= 25) {
    netScore += 1.2;
  }

  // Light calibration when text contains zero lexicon keywords (e.g. purely descriptive)
  const totalKeywords =
    titleScore.positiveHits.length +
    titleScore.negativeHits.length +
    prosScore.positiveHits.length +
    prosScore.negativeHits.length +
    consScore.positiveHits.length +
    consScore.negativeHits.length +
    freeScore.positiveHits.length +
    freeScore.negativeHits.length;

  if (totalKeywords === 0) {
    if (review.generalRating >= 4) netScore += 0.8;
    else if (review.generalRating <= 2) netScore -= 0.8;
  }

  const matchedPositive = Array.from(
    new Set([
      ...titleScore.positiveHits,
      ...prosScore.positiveHits,
      ...consScore.positiveHits,
      ...freeScore.positiveHits,
    ])
  );
  const matchedNegative = Array.from(
    new Set([
      ...titleScore.negativeHits,
      ...prosScore.negativeHits,
      ...consScore.negativeHits,
      ...freeScore.negativeHits,
    ])
  );

  let polarity: SentimentPolarity = "neutral";
  if (netScore >= 0.65) polarity = "positive";
  else if (netScore <= -0.65) polarity = "negative";

  return {
    reviewId: review.id,
    polarity,
    score: Number(netScore.toFixed(2)),
    matchedPositive,
    matchedNegative,
  };
}

export function analyzeCompanyTextSentiment(reviews: Review[]): CompanySentimentSummary {
  const realReviews = reviews.filter((rev) => !rev.isSimulated && !rev.excludedFromMetrics);
  const byReviewId = new Map<string, ReviewSentimentResult>();
  const posTermCounts = new Map<string, number>();
  const negTermCounts = new Map<string, number>();

  let positiveCount = 0;
  let neutralCount = 0;
  let negativeCount = 0;

  for (const rev of realReviews) {
    const res = analyzeReviewTextSentiment(rev);
    byReviewId.set(rev.id, res);
    if (res.polarity === "positive") positiveCount += 1;
    else if (res.polarity === "negative") negativeCount += 1;
    else neutralCount += 1;

    for (const term of res.matchedPositive) {
      posTermCounts.set(term, (posTermCounts.get(term) || 0) + 1);
    }
    for (const term of res.matchedNegative) {
      negTermCounts.set(term, (negTermCounts.get(term) || 0) + 1);
    }
  }

  const totalAnalyzed = realReviews.length;
  if (totalAnalyzed === 0) {
    return {
      totalAnalyzed: 0,
      positiveCount: 0,
      neutralCount: 0,
      negativeCount: 0,
      positivePct: 0,
      neutralPct: 0,
      negativePct: 0,
      dominantSentiment: "neutral",
      polarityIndex: 0,
      topPositiveTerms: [],
      topNegativeTerms: [],
      byReviewId,
    };
  }

  const positivePct = Math.round((positiveCount / totalAnalyzed) * 100);
  const negativePct = Math.round((negativeCount / totalAnalyzed) * 100);
  const neutralPct = Math.max(0, 100 - positivePct - negativePct);

  let dominantSentiment: SentimentPolarity = "neutral";
  if (positiveCount >= negativeCount && positiveCount >= neutralCount) {
    dominantSentiment = positiveCount > negativeCount ? "positive" : "neutral";
  }
  if (negativeCount > positiveCount && negativeCount >= neutralCount) {
    dominantSentiment = "negative";
  }

  const polarityIndex = Math.round(((positiveCount - negativeCount) / totalAnalyzed) * 100);

  const topPositiveTerms = Array.from(posTermCounts.entries())
    .map(([term, count]) => ({ term, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  const topNegativeTerms = Array.from(negTermCounts.entries())
    .map(([term, count]) => ({ term, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  return {
    totalAnalyzed,
    positiveCount,
    neutralCount,
    negativeCount,
    positivePct,
    neutralPct,
    negativePct,
    dominantSentiment,
    polarityIndex,
    topPositiveTerms,
    topNegativeTerms,
    byReviewId,
  };
}
