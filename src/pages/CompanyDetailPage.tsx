import React, { useState, useEffect, useMemo } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  Company,
  NationalDirectoryDataset,
  Review,
  ReviewReply,
  SalaryReport,
  InterviewReport,
} from "../types";
import { resolveBusinessGroupBySlugOrId } from "../lib/directorySearch";
import { ReviewCard, type ReviewDimensionKey } from "../components/ReviewCard";
import { ReviewShowcaseCarousel } from "../components/ReviewShowcaseCarousel";
import { CompanyDigestCard } from "../components/CompanyDigestCard";
import { CompanyCard } from "../components/CompanyCard";
import { SentimentThermometer } from "../components/SentimentThermometer";
import { StarRating } from "../components/StarRating";
import { SEO } from "../components/SEO";
import { EmptyState } from "../components/EmptyState";
import { CompanySalariesTab } from "../components/company/CompanySalariesTab";
import { CompanyInterviewsTab } from "../components/company/CompanyInterviewsTab";
import { CompanyDossierTab } from "../components/company/CompanyDossierTab";
import {
  CompanyAnalyticsBento,
  getSentimentTone,
} from "../components/company/CompanyAnalyticsBento";
import { useUserVotes } from "../hooks/useUserVotes";
import {
  analyzeCompanyTextSentiment,
  type SentimentPolarity,
} from "../lib/sentimentAnalysis";
import {
  buildContributorIndex,
  type ContributorIndex,
} from "../lib/contributorBadges";
import {
  incrementSalaryHelpful,
  incrementInterviewHelpful,
} from "../lib/firebase";
import {
  WORK_PILLARS,
  MIN_INTERNAL_REVIEWS_FOR_PRIMARY_SCORE,
  safeExternalUrl,
  resolveCompanyBadgeColor,
  normalizeLocationName,
  getCompanyDisplayScore,
  getResearchedSalarySpan,
  getEligibleReviews,
  evaluateSampleSufficiency,
} from "../lib/companyMetrics";
import { getStateMeta } from "../data/brazilLocations";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import {
  MapPin,
  Building2,
  PlusCircle,
  ShieldCheck,
  TrendingUp,
  ArrowLeft,
  ArrowDown,
  Banknote,
  Gift,
  Users,
  Star,
  CheckCircle2,
  AlertTriangle,
  Scale,
  MessageSquareQuote,
  Lock,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  FilterX,
  MessageSquare,
  Search,
  X,
  Clock,
  FileSearch,
} from "lucide-react";

interface CompanyDetailPageProps {
  company: Company;
  allCompanies?: Company[];
  directoryDataset?: NationalDirectoryDataset;
  allSalaries?: SalaryReport[];
  reviews: Review[];
  repliesByReviewId?: Map<string, ReviewReply[]>;
  contributorIndex?: ContributorIndex;
  salaries: SalaryReport[];
  interviews: InterviewReport[];
  onBack: () => void;
  onSelectCompany?: (companyId: string) => void;
  onOpenNewReviewForCompany: (companyId: string, initialTab?: "review" | "salary" | "interview") => void;
  onOpenReportModal: (review: Review) => void;
  onNavigateToCompare?: (companyId: string) => void;
  onRefreshData: () => void;
  onReplyAdded?: (reply: ReviewReply) => void;
  onReplyDeleted?: (replyId: string) => void;
  onReviewUpdated?: (updated: Review) => void;
}

interface TopicCluster {
  id: string;
  label: string;
  terms: string[];
}

const REVIEW_TOPICS: TopicCluster[] = [
  { id: "plr", label: "PLR & Bônus", terms: ["plr", "participação nos lucros", "bônus", "bonus", "premiação"] },
  { id: "fretado", label: "Fretado & Transporte", terms: ["fretado", "transporte", "ônibus", "vale-transporte", "estacionamento"] },
  { id: "beneficios", label: "Refeitório & Benefícios", terms: ["refeitório", "refeitorio", "alimentação", "alimentacao", "plano de saúde", "convênio", "benefício", "beneficio"] },
  { id: "metas", label: "Metas & Pressão", terms: ["pressão", "pressao", "meta", "cobrança", "cobranca", "hora extra", "banco de horas"] },
  { id: "lideranca", label: "Liderança & Gestão", terms: ["liderança", "lideranca", "gestão", "gestao", "gerente", "supervisor", "encarregado", "chefia"] },
  { id: "seguranca", label: "Segurança & EPI", terms: ["segurança", "seguranca", "epi", "acidente", "calor", "ruído", "ruido", "ergonomia"] },
  { id: "crescimento", label: "Carreira & Promoção", terms: ["crescimento", "promoção", "promocao", "carreira", "plano de carreira", "treinamento", "oportunidade"] },
  { id: "turnos", label: "Turnos & Jornada", terms: ["turno", "madrugada", "escala", "revezamento", "sábado", "sabado", "jornada"] },
];

const PILLAR_ICONS: Record<ReviewDimensionKey, React.ComponentType<{ className?: string }>> = {
  salario: Banknote,
  beneficios: Gift,
  ambiente: Building2,
  lideranca: Users,
  crescimento: TrendingUp,
  seguranca: ShieldCheck,
};

function parseTabParam(raw: string | null): "reviews" | "salaries" | "interviews" | "dossier" {
  if (raw === "salarios" || raw === "salaries") return "salaries";
  if (raw === "entrevistas" || raw === "interviews") return "interviews";
  if (raw === "dossie" || raw === "dossier") return "dossier";
  return "reviews";
}

function normalizeSearch(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export const CompanyDetailPage: React.FC<CompanyDetailPageProps> = ({
  company,
  allCompanies = [],
  directoryDataset,
  allSalaries = [],
  reviews,
  repliesByReviewId,
  contributorIndex,
  salaries,
  interviews,
  onBack,
  onSelectCompany,
  onOpenNewReviewForCompany,
  onOpenReportModal,
  onNavigateToCompare,
  onRefreshData,
  onReplyAdded,
  onReplyDeleted,
  onReviewUpdated,
}) => {
  const { currentUser, openAuthModal, showToast } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const { parentGroup, companyEstablishments } = useMemo(() => {
    if (!directoryDataset) {
      return { parentGroup: null, companyEstablishments: [] };
    }
    const dirComp =
      directoryDataset.companies.find((c) => c.id === company.id) || company;
    const gId = dirComp.businessGroupId;
    const resolvedGroup = gId
      ? resolveBusinessGroupBySlugOrId(directoryDataset.groups, gId) || null
      : null;
    const units = directoryDataset.establishments.filter(
      (e) => e.companyId === company.id
    );
    return { parentGroup: resolvedGroup, companyEstablishments: units };
  }, [directoryDataset, company]);
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<"reviews" | "salaries" | "interviews" | "dossier">(() =>
    location.hash.startsWith("#review-") ? "reviews" : parseTabParam(searchParams.get("tab"))
  );

  // Switchable analytics mode in Bento Row 2
  const [analyticsPanelMode, setAnalyticsPanelMode] = useState<"evolution" | "department" | "shift">(
    "evolution"
  );

  // Faceted Review Filters
  const [reviewFilter, setReviewFilter] = useState<"all" | "current" | "former">("all");
  const [sentimentFilter, setSentimentFilter] = useState<"all" | "positive" | "critical">("all");
  const [textSentimentFilter, setTextSentimentFilter] = useState<SentimentPolarity | null>(null);
  const [departmentFilter, setDepartmentFilter] = useState<string>("");
  const [shiftFilter, setShiftFilter] = useState<string>("");
  const [yearFilter, setYearFilter] = useState<string>("");
  const [topicFilter, setTopicFilter] = useState<string>("");
  const [keywordQuery, setKeywordQuery] = useState<string>("");
  const [dimensionFocus, setDimensionFocus] = useState<ReviewDimensionKey | null>(null);
  const [discussionOnly, setDiscussionOnly] = useState(false);
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<
    "helpful" | "recent" | "highest" | "lowest" | "most_discussed"
  >("helpful");

  const [reviewOriginFilter, setReviewOriginFilter] = useState<"all" | "real" | "simulated">("all");
  const [selectedEstablishmentId, setSelectedEstablishmentId] = useState<string>("");
  const [compareCompanyId, setCompareCompanyId] = useState<string>("");
  const [logoFailed, setLogoFailed] = useState(false);
  const [highlightedReviewId, setHighlightedReviewId] = useState<string | null>(null);
  const [visibleReviews, setVisibleReviews] = useState(8);

  const selectedEstablishment = useMemo(
    () =>
      selectedEstablishmentId
        ? companyEstablishments.find((e) => e.id === selectedEstablishmentId) || null
        : null,
    [companyEstablishments, selectedEstablishmentId]
  );

  const publicReviews = useMemo(
    () =>
      reviews.filter(
        (r) =>
          (r.status === "approved" ||
            (currentUser?.id && r.userId === currentUser.id && r.status !== "rejected")) &&
          (!selectedEstablishmentId || r.establishmentId === selectedEstablishmentId)
      ),
    [reviews, currentUser?.id, selectedEstablishmentId]
  );
  const realPublicReviews = useMemo(
    () => getEligibleReviews(publicReviews),
    [publicReviews]
  );
  const simulatedPublicReviews = useMemo(
    () => publicReviews.filter((r) => Boolean(r.isSimulated || r.excludedFromMetrics)),
    [publicReviews]
  );
  const sampleSufficiency = useMemo(
    () => evaluateSampleSufficiency(realPublicReviews),
    [realPublicReviews]
  );
  const publicSalaries = useMemo(
    () => salaries.filter((s) => !s.status || s.status === "approved"),
    [salaries]
  );
  const publicInterviews = useMemo(
    () => interviews.filter((i) => !i.status || i.status === "approved"),
    [interviews]
  );

  const reviewIds = useMemo(() => realPublicReviews.map((r) => r.id), [realPublicReviews]);
  const salaryIds = useMemo(() => publicSalaries.map((s) => s.id), [publicSalaries]);
  const interviewIds = useMemo(() => publicInterviews.map((i) => i.id), [publicInterviews]);

  const { votes: userReviewVotes } = useUserVotes("reviews", reviewIds, currentUser?.id);
  const { votes: salaryVotes, setVotes: setSalaryVotes } = useUserVotes(
    "salaries",
    salaryIds,
    currentUser?.id
  );
  const { votes: interviewVotes, setVotes: setInterviewVotes } = useUserVotes(
    "interviews",
    interviewIds,
    currentUser?.id
  );

  const votedIds = useMemo(
    () => new Set([...Object.keys(salaryVotes), ...Object.keys(interviewVotes)]),
    [salaryVotes, interviewVotes]
  );

  useEffect(() => {
    setLogoFailed(false);
    setStarFilter(null);
    setSentimentFilter("all");
    setTextSentimentFilter(null);
    setReviewFilter("all");
    setSelectedEstablishmentId("");
    setDepartmentFilter("");
    setShiftFilter("");
    setYearFilter("");
    setTopicFilter("");
    setKeywordQuery("");
    setDimensionFocus(null);
    setDiscussionOnly(false);
    setCompareCompanyId("");
    setAnalyticsPanelMode("evolution");
  }, [company.id, company.logoUrl]);

  useEffect(() => {
    setVisibleReviews(8);
  }, [
    company.id,
    reviewFilter,
    reviewOriginFilter,
    selectedEstablishmentId,
    sentimentFilter,
    textSentimentFilter,
    departmentFilter,
    shiftFilter,
    yearFilter,
    topicFilter,
    keywordQuery,
    dimensionFocus,
    discussionOnly,
    starFilter,
    sortBy,
  ]);

  useEffect(() => {
    if (location.hash.startsWith("#review-")) return;
    const urlTab = parseTabParam(searchParams.get("tab"));
    setActiveTab(urlTab);
  }, [searchParams, location.hash]);

  const handleSelectTab = (tab: "reviews" | "salaries" | "interviews" | "dossier") => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    if (tab === "reviews") {
      next.delete("tab");
    } else if (tab === "salaries") {
      next.set("tab", "salarios");
    } else if (tab === "interviews") {
      next.set("tab", "entrevistas");
    } else {
      next.set("tab", "dossie");
    }
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    const hash = location.hash || "";
    if (hash.startsWith("#review-")) {
      const targetReviewId = hash.slice("#review-".length);
      setActiveTab("reviews");
      setReviewFilter("all");
      setSentimentFilter("all");
      setTextSentimentFilter(null);
      setDepartmentFilter("");
      setShiftFilter("");
      setYearFilter("");
      setTopicFilter("");
      setKeywordQuery("");
      setDimensionFocus(null);
      setDiscussionOnly(false);
      setStarFilter(null);
      setVisibleReviews((prev) => Math.max(prev, publicReviews.length));
      setHighlightedReviewId(targetReviewId);

      const timer = window.setTimeout(() => {
        const el = document.getElementById(`review-${targetReviewId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 150);
      return () => window.clearTimeout(timer);
    }
    setHighlightedReviewId(null);
  }, [location.hash, publicReviews.length]);

  const getVisibleReplyCount = (reviewId: string) => {
    const list = repliesByReviewId?.get(reviewId) || [];
    return list.filter(
      (x) =>
        x.status === "approved" ||
        (currentUser?.id && x.authorUid === currentUser.id) ||
        currentUser?.role === "admin"
    ).length;
  };

  const reviewsWithDiscussionsCount = useMemo(
    () => realPublicReviews.filter((r) => getVisibleReplyCount(r.id) > 0).length,
    [realPublicReviews, repliesByReviewId, currentUser?.id, currentUser?.role]
  );

  // Recency insight (last 12 months vs overall — STRICTLY REAL REVIEWS)
  const recencyInsight = useMemo(() => {
    if (realPublicReviews.length === 0) return null;
    const cutoff = Date.now() - 365 * 24 * 60 * 60 * 1000;
    const recent = realPublicReviews.filter((r) => {
      const ts = new Date(r.createdAt).getTime();
      return Number.isFinite(ts) && ts >= cutoff;
    });
    if (recent.length === 0) return null;
    const avg = Number(
      (recent.reduce((sum, r) => sum + r.generalRating, 0) / recent.length).toFixed(1)
    );
    return { avg, count: recent.length };
  }, [realPublicReviews]);

  // Comparable & Local Companies
  const comparableCompanies = useMemo(() => {
    const others = allCompanies.filter(
      (c) => c.id !== company.id && (!c.status || c.status === "approved")
    );
    const normCity = normalizeLocationName(company.cityName);
    return [...others].sort((a, b) => {
      const aSameCity = a.state === company.state && normalizeLocationName(a.cityName) === normCity;
      const bSameCity = b.state === company.state && normalizeLocationName(b.cityName) === normCity;
      if (aSameCity !== bSameCity) return aSameCity ? -1 : 1;
      const aSameSeg = a.segment === company.segment;
      const bSameSeg = b.segment === company.segment;
      if (aSameSeg !== bSameSeg) return aSameSeg ? -1 : 1;
      return b.ratingsCount - a.ratingsCount;
    });
  }, [allCompanies, company.id, company.state, company.cityName, company.segment]);

  const compareCompany = useMemo(
    () =>
      compareCompanyId
        ? comparableCompanies.find((c) => c.id === compareCompanyId) || null
        : null,
    [comparableCompanies, compareCompanyId]
  );

  const relatedCompanies = useMemo(() => comparableCompanies.slice(0, 3), [comparableCompanies]);

  const topicCounts = useMemo(() => {
    const results: Array<TopicCluster & { count: number }> = [];
    for (const topic of REVIEW_TOPICS) {
      let count = 0;
      for (const r of realPublicReviews) {
        const blob = normalizeSearch(`${r.title} ${r.pros} ${r.cons} ${r.freeComment || ""}`);
        if (topic.terms.some((t) => blob.includes(normalizeSearch(t)))) {
          count += 1;
        }
      }
      if (count > 0) results.push({ ...topic, count });
    }
    return results.sort((a, b) => b.count - a.count).slice(0, 6);
  }, [realPublicReviews]);

  const { shiftBreakdown, departmentBreakdown, availableYears } = useMemo(() => {
    const shiftMap = new Map<string, { sum: number; count: number }>();
    const deptMap = new Map<string, { sum: number; count: number }>();
    const yearsSet = new Set<string>();

    for (const r of realPublicReviews) {
      const sh = r.workShift || "Diurno / Comercial";
      const shEntry = shiftMap.get(sh) || { sum: 0, count: 0 };
      shEntry.sum += r.generalRating;
      shEntry.count += 1;
      shiftMap.set(sh, shEntry);

      const dp = r.department || "Geral";
      const dpEntry = deptMap.get(dp) || { sum: 0, count: 0 };
      dpEntry.sum += r.generalRating;
      dpEntry.count += 1;
      deptMap.set(dp, dpEntry);

      if (r.experienceYear) {
        yearsSet.add(String(r.experienceYear));
      }
    }

    const toRows = (map: Map<string, { sum: number; count: number }>) =>
      Array.from(map.entries())
        .map(([label, v]) => ({
          label,
          count: v.count,
          avg: Number((v.sum / v.count).toFixed(1)),
        }))
        .sort((a, b) => b.count - a.count);

    return {
      shiftBreakdown: toRows(shiftMap),
      departmentBreakdown: toRows(deptMap),
      availableYears: Array.from(yearsSet).sort((a, b) => Number(b) - Number(a)),
    };
  }, [realPublicReviews]);

  const sentimentSummary = useMemo(
    () => analyzeCompanyTextSentiment(realPublicReviews),
    [realPublicReviews]
  );

  const resolvedContributorIndex = useMemo(() => {
    if (contributorIndex) return contributorIndex;
    const flatReplies: ReviewReply[] = [];
    if (repliesByReviewId) {
      repliesByReviewId.forEach((list) => flatReplies.push(...list));
    }
    return buildContributorIndex({
      reviews: realPublicReviews,
      replies: flatReplies,
      salaries: publicSalaries,
      interviews: publicInterviews,
      currentUser,
    });
  }, [contributorIndex, realPublicReviews, repliesByReviewId, publicSalaries, publicInterviews, currentUser]);

  const filteredReviews = useMemo(() => {
    const normKeyword = normalizeSearch(keywordQuery.trim());
    const activeTopic = topicFilter
      ? REVIEW_TOPICS.find((t) => t.id === topicFilter) || null
      : null;

    const base = publicReviews.filter((r) => {
      const rIsSim = Boolean(r.isSimulated || r.excludedFromMetrics);
      if (reviewOriginFilter === "real" && rIsSim) return false;
      if (reviewOriginFilter === "simulated" && !rIsSim) return false;
      if (reviewFilter === "current" && r.employeeStatus !== "current") return false;
      if (reviewFilter === "former" && r.employeeStatus !== "former") return false;
      if (starFilter !== null && Math.round(r.generalRating) !== starFilter) return false;
      if (sentimentFilter === "positive" && r.generalRating < 4) return false;
      if (sentimentFilter === "critical" && r.generalRating > 2.5) return false;
      if (textSentimentFilter) {
        const textPolarity = sentimentSummary.byReviewId.get(r.id)?.polarity;
        if (textPolarity !== textSentimentFilter) return false;
      }
      if (departmentFilter && (r.department || "Geral") !== departmentFilter) return false;
      if (shiftFilter && (r.workShift || "Diurno / Comercial") !== shiftFilter) return false;
      if (yearFilter && String(r.experienceYear) !== yearFilter) return false;
      if (discussionOnly && getVisibleReplyCount(r.id) === 0) return false;

      if (activeTopic) {
        const blob = normalizeSearch(`${r.title} ${r.pros} ${r.cons} ${r.freeComment || ""}`);
        if (!activeTopic.terms.some((t) => blob.includes(normalizeSearch(t)))) return false;
      }

      if (normKeyword) {
        const blob = normalizeSearch(
          `${r.title} ${r.pros} ${r.cons} ${r.freeComment || ""} ${r.userRole} ${r.department}`
        );
        if (!blob.includes(normKeyword)) return false;
      }

      return true;
    });

    return [...base].sort((a, b) => {
      if (dimensionFocus) {
        const scoreDiff =
          (b.categoryRatings?.[dimensionFocus] ?? b.generalRating) -
          (a.categoryRatings?.[dimensionFocus] ?? a.generalRating);
        if (scoreDiff !== 0) return scoreDiff;
      }
      if (sortBy === "most_discussed") {
        const diff = getVisibleReplyCount(b.id) - getVisibleReplyCount(a.id);
        if (diff !== 0) return diff;
      }
      if (sortBy === "helpful") return (b.helpfulCount || 0) - (a.helpfulCount || 0);
      if (sortBy === "highest") return b.generalRating - a.generalRating;
      if (sortBy === "lowest") return a.generalRating - b.generalRating;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [
    publicReviews,
    reviewFilter,
    reviewOriginFilter,
    starFilter,
    sentimentFilter,
    textSentimentFilter,
    sentimentSummary,
    departmentFilter,
    shiftFilter,
    yearFilter,
    topicFilter,
    keywordQuery,
    dimensionFocus,
    discussionOnly,
    sortBy,
    repliesByReviewId,
    currentUser?.id,
    currentUser?.role,
  ]);

  const safeWebsite = useMemo(() => safeExternalUrl(company.websiteUrl), [company.websiteUrl]);
  const badgeColorClass = resolveCompanyBadgeColor(company.badgeBgColor);
  const displayScore = useMemo(() => getCompanyDisplayScore(company), [company]);
  const researchedSpan = useMemo(() => getResearchedSalarySpan(company), [company]);
  const validExternalBenchmarks = useMemo(
    () =>
      (company.externalBenchmarks || []).filter(
        (b): b is NonNullable<Company["externalBenchmarks"]>[number] & { rating: number } =>
          typeof b.rating === "number" && Number.isFinite(b.rating) && b.rating > 0
      ),
    [company.externalBenchmarks]
  );
  const overallTone =
    displayScore.sourceType === "internal"
      ? getSentimentTone(company.overallRating)
      : displayScore.sourceType === "external"
      ? {
          label: "Média Externa",
          pillarLabel: "Externo",
          text: "text-blue-700 dark:text-blue-400",
          badge:
            "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300",
          bar: "bg-blue-500",
          hex: "#2563eb",
        }
      : {
          label: "Sem nota pública",
          pillarLabel: "S/N",
          text: "text-slate-600 dark:text-slate-400",
          badge:
            "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300",
          bar: "bg-slate-400",
          hex: "#64748b",
        };
  const stateMeta = getStateMeta(company.state);

  const structuredData = useMemo(
    () => ({
      "@context": "https://schema.org",
      "@type": "Organization",
      name: company.name,
      ...(safeWebsite ? { url: safeWebsite } : {}),
      address: {
        "@type": "PostalAddress",
        addressLocality: company.cityName,
        addressRegion: company.state,
        addressCountry: "BR",
      },
      ...(company.ratingsCount > 0
        ? {
            aggregateRating: {
              "@type": "EmployerAggregateRating",
              ratingValue: company.overallRating,
              bestRating: 5,
              worstRating: 0,
              ratingCount: company.ratingsCount,
            },
          }
        : {}),
    }),
    [company.name, company.cityName, company.state, company.ratingsCount, company.overallRating, safeWebsite]
  );

  const ratingDistribution = useMemo(
    () =>
      [5, 4, 3, 2, 1, 0].map((stars) => {
        const count = realPublicReviews.filter((r) => Math.round(r.generalRating) === stars).length;
        const percentage = realPublicReviews.length > 0 ? Math.round((count / realPublicReviews.length) * 100) : 0;
        const barColor =
          stars >= 4 ? "bg-emerald-500" : stars === 3 ? "bg-amber-400" : "bg-rose-500";
        const labelColor =
          stars >= 4
            ? "text-emerald-700 dark:text-emerald-400"
            : stars === 3
            ? "text-amber-700 dark:text-amber-400"
            : "text-rose-700 dark:text-rose-400";
        return {
          starValue: stars,
          label: `${stars} ★`,
          count,
          percentage,
          barColor,
          labelColor,
        };
      }),
    [realPublicReviews]
  );

  const pillarMetrics = useMemo(() => {
    const items = WORK_PILLARS.map((pillar) => ({
      key: pillar.key,
      title: pillar.shortLabel,
      score: company.categoryRatings?.[pillar.key] ?? 0,
      compareScore: compareCompany ? compareCompany.categoryRatings?.[pillar.key] ?? 0 : null,
      icon: PILLAR_ICONS[pillar.key],
    }));
    const ranked = [...items].sort((a, b) => b.score - a.score);
    return {
      radarData: items.map((item) => ({
        subject: item.title,
        score: Number(item.score.toFixed(1)),
        ...(item.compareScore !== null ? { compareScore: Number(item.compareScore.toFixed(1)) } : {}),
        fullMark: 5,
      })),
      ranked,
      best: ranked[0],
      worst: ranked[ranked.length - 1],
    };
  }, [company.categoryRatings, compareCompany]);

  const workforceStats = useMemo(() => {
    const total = realPublicReviews.length;
    if (total === 0) {
      return {
        currentPct: 50,
        formerPct: 50,
        currentCount: 0,
        formerCount: 0,
        topContract: "CLT",
        topShift: "Diurno / Comercial",
      };
    }
    const currentCount = realPublicReviews.filter((r) => r.employeeStatus === "current").length;
    const formerCount = total - currentCount;
    const currentPct = Math.round((currentCount / total) * 100);
    const formerPct = 100 - currentPct;

    const contractCounts: Record<string, number> = {};
    const shiftCounts: Record<string, number> = {};
    for (const rev of realPublicReviews) {
      if (rev.contractType) contractCounts[rev.contractType] = (contractCounts[rev.contractType] || 0) + 1;
      if (rev.workShift) shiftCounts[rev.workShift] = (shiftCounts[rev.workShift] || 0) + 1;
    }

    const topContract = Object.entries(contractCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "CLT";
    const topShift = Object.entries(shiftCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "Diurno / Comercial";

    return { currentPct, formerPct, currentCount, formerCount, topContract, topShift };
  }, [realPublicReviews]);

  const historyInfo = useMemo(() => {
    const countByYear = new Map<string, number>();
    for (const r of realPublicReviews) {
      const y = String(r.experienceYear);
      countByYear.set(y, (countByYear.get(y) || 0) + 1);
    }

    const history = (company.ratingHistory || []).map((pt) => ({
      ...pt,
      sampleCount: countByYear.get(String(pt.year)) ?? 0,
    }));

    if (history.length < 2) {
      return { data: history, delta: null as number | null };
    }
    const last = history[history.length - 1]?.rating ?? company.overallRating;
    const prev = history[history.length - 2]?.rating ?? last;
    return {
      data: history,
      delta: Number((last - prev).toFixed(1)),
    };
  }, [company.ratingHistory, company.overallRating, realPublicReviews]);

  const hasActiveReviewFilter =
    reviewFilter !== "all" ||
    reviewOriginFilter !== "all" ||
    selectedEstablishmentId !== "" ||
    sentimentFilter !== "all" ||
    textSentimentFilter !== null ||
    departmentFilter !== "" ||
    shiftFilter !== "" ||
    yearFilter !== "" ||
    topicFilter !== "" ||
    keywordQuery.trim() !== "" ||
    dimensionFocus !== null ||
    discussionOnly ||
    starFilter !== null;

  const resetReviewFilters = () => {
    setReviewFilter("all");
    setReviewOriginFilter("all");
    setSelectedEstablishmentId("");
    setSentimentFilter("all");
    setTextSentimentFilter(null);
    setDepartmentFilter("");
    setShiftFilter("");
    setYearFilter("");
    setTopicFilter("");
    setKeywordQuery("");
    setDimensionFocus(null);
    setDiscussionOnly(false);
    setStarFilter(null);
  };

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ id: string; label: string; onRemove: () => void }> = [];
    if (starFilter !== null) {
      chips.push({
        id: "star",
        label: `${starFilter} ★`,
        onRemove: () => setStarFilter(null),
      });
    }
    if (reviewFilter !== "all") {
      chips.push({
        id: "status",
        label: reviewFilter === "current" ? "Atuais" : "Ex-funcionários",
        onRemove: () => setReviewFilter("all"),
      });
    }
    if (sentimentFilter !== "all") {
      chips.push({
        id: "sentiment",
        label: sentimentFilter === "positive" ? "Notas positivas" : "Notas críticas",
        onRemove: () => setSentimentFilter("all"),
      });
    }
    if (textSentimentFilter) {
      const label =
        textSentimentFilter === "positive"
          ? "Sentimento: Positivo"
          : textSentimentFilter === "neutral"
          ? "Sentimento: Neutro"
          : "Sentimento: Negativo";
      chips.push({
        id: "text-sentiment",
        label,
        onRemove: () => setTextSentimentFilter(null),
      });
    }
    if (dimensionFocus) {
      const title = WORK_PILLARS.find((p) => p.key === dimensionFocus)?.shortLabel || dimensionFocus;
      chips.push({
        id: "dimension",
        label: `Foco: ${title}`,
        onRemove: () => setDimensionFocus(null),
      });
    }
    if (departmentFilter) {
      chips.push({
        id: "dept",
        label: `Setor: ${departmentFilter}`,
        onRemove: () => setDepartmentFilter(""),
      });
    }
    if (shiftFilter) {
      chips.push({
        id: "shift",
        label: `Turno: ${shiftFilter}`,
        onRemove: () => setShiftFilter(""),
      });
    }
    if (yearFilter) {
      chips.push({
        id: "year",
        label: `Ano: ${yearFilter}`,
        onRemove: () => setYearFilter(""),
      });
    }
    if (topicFilter) {
      const topicLabel = REVIEW_TOPICS.find((t) => t.id === topicFilter)?.label || topicFilter;
      chips.push({
        id: "topic",
        label: `Tema: ${topicLabel}`,
        onRemove: () => setTopicFilter(""),
      });
    }
    if (discussionOnly) {
      chips.push({
        id: "discussion",
        label: "Com discussão",
        onRemove: () => setDiscussionOnly(false),
      });
    }
    if (keywordQuery.trim()) {
      chips.push({
        id: "keyword",
        label: `Termo: "${keywordQuery.trim()}"`,
        onRemove: () => setKeywordQuery(""),
      });
    }
    return chips;
  }, [
    starFilter,
    reviewFilter,
    sentimentFilter,
    textSentimentFilter,
    dimensionFocus,
    departmentFilter,
    shiftFilter,
    yearFilter,
    topicFilter,
    discussionOnly,
    keywordQuery,
  ]);

  const handleVoteSalary = async (salaryId: string) => {
    if (votedIds.has(salaryId)) return;
    if (!currentUser) {
      showToast("Entre com sua conta para registrar seu voto.", "info");
      openAuthModal();
      return;
    }
    if (currentUser.isSuspended) {
      showToast("Sua conta está suspensa para interações. Contate a moderação.", "error");
      return;
    }
    try {
      await incrementSalaryHelpful(salaryId);
      setSalaryVotes((prev) => ({ ...prev, [salaryId]: "helpful" }));
      onRefreshData();
      showToast("Voto registrado.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("ALREADY_VOTED")) {
        setSalaryVotes((prev) => ({ ...prev, [salaryId]: "helpful" }));
        showToast("Você já votou neste registro salarial.", "info");
      } else if (msg.includes("NOT_SYNCED_YET")) {
        showToast("Este registro de catálogo ainda aguarda publicação na nuvem pelo administrador.", "info");
      } else {
        showToast("Não foi possível registrar seu voto agora.", "error");
      }
    }
  };

  const handleVoteInterview = async (interviewId: string) => {
    if (votedIds.has(interviewId)) return;
    if (!currentUser) {
      showToast("Entre com sua conta para registrar seu voto.", "info");
      openAuthModal();
      return;
    }
    if (currentUser.isSuspended) {
      showToast("Sua conta está suspensa para interações. Contate a moderação.", "error");
      return;
    }
    try {
      await incrementInterviewHelpful(interviewId);
      setInterviewVotes((prev) => ({ ...prev, [interviewId]: "helpful" }));
      onRefreshData();
      showToast("Voto registrado.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("ALREADY_VOTED")) {
        setInterviewVotes((prev) => ({ ...prev, [interviewId]: "helpful" }));
        showToast("Você já votou neste relato de entrevista.", "info");
      } else if (msg.includes("NOT_SYNCED_YET")) {
        showToast("Este relato de catálogo ainda aguarda publicação na nuvem pelo administrador.", "info");
      } else {
        showToast("Não foi possível registrar seu voto agora.", "error");
      }
    }
  };

  const scrollToReviewsList = () => {
    const el = document.getElementById("depoimentos-lista");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Gauge geometry
  const gaugeRadius = 34;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;
  const effectiveGaugeScore = displayScore.score ?? 0;
  const gaugeProgress = Math.min(1, Math.max(0, effectiveGaugeScore / 5)) * gaugeCircumference;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 text-slate-900 dark:text-slate-100">
      <SEO
        title={`${company.name} — Avaliações, Salários e Entrevistas | Empregômetro`}
        description={`Notas, faixas salariais, turnos de trabalho e relatos de trabalhadores da ${company.name} em ${company.cityName} - ${company.state}.`}
        canonicalUrl={typeof window !== "undefined" ? `${window.location.origin}/empresa/${company.slug}` : undefined}
        structuredData={structuredData}
      />

      {/* Contextual Navigation & Territorial Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar para Lista de Empresas</span>
          </button>

          <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">|</span>

          <nav
            aria-label="Localização territorial da empresa"
            className="hidden sm:flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400"
          >
            <Link to="/explorar" className="hover:text-blue-700 dark:hover:text-blue-400">
              Mapa do Brasil
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />
            <Link
              to={`/explorar?uf=${encodeURIComponent(company.state)}`}
              className="hover:text-blue-700 dark:hover:text-blue-400"
            >
              {stateMeta ? `${stateMeta.name} (${company.state})` : company.state}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />
            <Link
              to={`/explorar?uf=${encodeURIComponent(company.state)}&cidade=${encodeURIComponent(company.cityName)}`}
              className="hover:text-blue-700 dark:hover:text-blue-400"
            >
              {company.cityName}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />
            <span className="text-slate-900 dark:text-slate-100 truncate max-w-[180px]">{company.name}</span>
          </nav>
        </div>

        <Link
          to={`/explorar?uf=${encodeURIComponent(company.state)}&cidade=${encodeURIComponent(company.cityName)}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
        >
          <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>Ver no Mapa</span>
        </Link>
      </div>

      {/* Hero Profile Header with Visual Score Gauge & Recency Signal */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4 min-w-0">
            {company.logoUrl && !logoFailed ? (
              <img
                src={company.logoUrl}
                alt={company.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-contain bg-slate-50 dark:bg-slate-800 p-2 border border-slate-200 dark:border-slate-700 shrink-0"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <div
                className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl ${badgeColorClass} text-white flex items-center justify-center font-black text-2xl sm:text-3xl shrink-0`}
              >
                {company.name.charAt(0)}
              </div>
            )}

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold">
                <span className="text-blue-700 dark:text-blue-400">{company.segment}</span>
                {company.verifiedStatus && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Cadastro conferido</span>
                    </span>
                  </>
                )}
                {company.cnpj && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                    <span className="text-slate-500 dark:text-slate-400 font-medium tabular-nums">CNPJ {company.cnpj}</span>
                  </>
                )}
                {parentGroup && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                    <Link
                      to={`/grupo/${parentGroup.slug}`}
                      className="text-blue-700 dark:text-blue-400 hover:underline font-bold inline-flex items-center gap-1"
                    >
                      <span>Grupo: {parentGroup.tradeName}</span>
                    </Link>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
                {company.name}
              </h1>

              <div className="flex flex-wrap items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
                <span className="flex items-center gap-1">
                  <MapPin className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                  {company.cityName} - {company.state}
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                <span>
                  {displayScore.sourceType === "external"
                    ? `${company.ratingsCount} ${
                        company.ratingsCount === 1 ? "relato interno" : "relatos internos"
                      } · ${displayScore.count} ${
                        displayScore.count === 1 ? "portal público" : "portais públicos"
                      }`
                    : company.ratingsCount > 0
                    ? `${company.ratingsCount} ${
                        company.ratingsCount === 1 ? "avaliação" : "avaliações"
                      }`
                    : "Sem avaliações"}
                </span>
                {realPublicReviews.length > 0 &&
                  realPublicReviews.length < MIN_INTERNAL_REVIEWS_FOR_PRIMARY_SCORE && (
                    <>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                      <span className="text-xs font-bold text-amber-700 dark:text-amber-400">
                        Amostra inicial ({realPublicReviews.length}{" "}
                        {realPublicReviews.length === 1 ? "relato real" : "relatos reais"})
                      </span>
                    </>
                  )}
                {safeWebsite && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                    <a
                      href={safeWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-bold"
                    >
                      <span>Site oficial</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </>
                )}
              </div>

              {validExternalBenchmarks.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-bold tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400 font-semibold">Portais externos:</span>
                  {validExternalBenchmarks.map((bench) => (
                    <span
                      key={bench.source}
                      className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                    >
                      {bench.source}: {bench.rating.toFixed(1)}/5
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Visual Score Gauge + Recency + CTAs */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 shrink-0">
            <div className="flex items-center gap-3.5 pr-2">
              <div
                className="relative w-20 h-20 shrink-0"
                aria-label={
                  displayScore.score !== null
                    ? `${displayScore.sourceType === "external" ? "Média externa" : "Nota geral"} ${displayScore.score.toFixed(1)} de 5`
                    : "Empresa sem nota pública registrada"
                }
              >
                <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                  <circle
                    cx="40"
                    cy="40"
                    r={gaugeRadius}
                    fill="none"
                    stroke={isDark ? "#1e293b" : "#f1f5f9"}
                    strokeWidth="7"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r={gaugeRadius}
                    fill="none"
                    stroke={overallTone.hex}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={gaugeCircumference}
                    strokeDashoffset={gaugeCircumference - gaugeProgress}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center tabular-nums">
                  <span className={`text-xl font-black leading-none ${overallTone.text}`}>
                    {displayScore.score !== null ? displayScore.score.toFixed(1) : "S/N"}
                  </span>
                  <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 mt-0.5">/ 5.0</span>
                </div>
              </div>

              <div className="space-y-1">
                <span className={`inline-block text-xs font-extrabold px-2 py-0.5 rounded-md border ${overallTone.badge}`}>
                  {overallTone.label}
                </span>
                <StarRating rating={displayScore.score ?? 0} size="sm" />
                {displayScore.sourceType === "internal" && company.ratingsCount > 0 ? (
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                    <span
                      className={
                        company.recommendationPercentage >= 60
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-rose-700 dark:text-rose-400"
                      }
                    >
                      {company.recommendationPercentage}% recomendam
                    </span>{" "}
                    a empresa
                  </p>
                ) : displayScore.sourceType === "external" ? (
                  <p className="text-xs font-bold text-blue-800 dark:text-blue-300 tabular-nums">
                    {displayScore.sourcesLabel} · {displayScore.count}{" "}
                    {displayScore.count === 1 ? "fonte" : "fontes"}
                    {company.ratingsCount > 0
                      ? ` (${company.ratingsCount} ${
                          company.ratingsCount === 1 ? "relato interno" : "relatos internos"
                        })`
                      : ""}
                  </p>
                ) : (
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Sem avaliações em portais públicos
                  </p>
                )}
                {recencyInsight && (
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" />
                    <span>
                      Últimos 12 meses: {recencyInsight.avg.toFixed(1)} (n={recencyInsight.count})
                    </span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onNavigateToCompare && (
                <button
                  type="button"
                  onClick={() => onNavigateToCompare(company.id)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Scale className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Comparar</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenNewReviewForCompany(company.id, "review")}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Avaliar Empresa</span>
              </button>
            </div>
          </div>
        </div>

        <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed pt-4 border-t border-slate-100 dark:border-slate-800">
          {company.description}
        </p>

        {/* Quiet independent platform note + micro-contribution shortcuts & quick jump */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          <div className="flex items-start gap-2">
            <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Página independente para relatos anônimos de trabalhadores. A empresa não possui acesso aos autores nem canal de resposta direta nesta plataforma.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => onOpenNewReviewForCompany(company.id, "salary")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/80 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs font-extrabold text-emerald-800 dark:text-emerald-300 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Banknote className="w-3.5 h-3.5" />
              <span>Informar salário</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenNewReviewForCompany(company.id, "interview")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap transition-colors"
            >
              <MessageSquareQuote className="w-3.5 h-3.5" />
              <span>Relatar entrevista</span>
            </button>
            {activeTab === "reviews" && publicReviews.length > 0 && (
              <button
                type="button"
                onClick={scrollToReviewsList}
                className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-extrabold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap tabular-nums"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span>Pular para Depoimentos ({publicReviews.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Navigation (URL synced) */}
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pt-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => handleSelectTab("reviews")}
            className={`px-4 py-3 font-bold text-sm border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap cursor-pointer ${
              activeTab === "reviews"
                ? "border-blue-600 text-blue-700 dark:text-blue-400"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <Star className="w-4 h-4" />
            <span>Avaliações ({publicReviews.length})</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab("salaries")}
            className={`px-4 py-3 font-bold text-sm border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap cursor-pointer ${
              activeTab === "salaries"
                ? "border-emerald-600 text-emerald-700 dark:text-emerald-400"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <Banknote className="w-4 h-4" />
            <span>Salários ({publicSalaries.length + (company.researchedSalaries?.length || 0)})</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab("interviews")}
            className={`px-4 py-3 font-bold text-sm border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap cursor-pointer ${
              activeTab === "interviews"
                ? "border-slate-900 dark:border-slate-100 text-slate-900 dark:text-slate-50"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <MessageSquareQuote className="w-4 h-4" />
            <span>Entrevistas ({publicInterviews.length})</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab("dossier")}
            className={`px-4 py-3 font-bold text-sm border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap cursor-pointer ${
              activeTab === "dossier"
                ? "border-indigo-600 text-indigo-700 dark:text-indigo-400"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <FileSearch className="w-4 h-4" />
            <span>Dossiê &amp; Fontes</span>
          </button>
        </div>
      </section>

      {/* Prompt shortcut to Dossiê & Fontes when internal reviews < minimum threshold */}
      {activeTab === "reviews" &&
      realPublicReviews.length < MIN_INTERNAL_REVIEWS_FOR_PRIMARY_SCORE &&
      (company.externalBenchmarks?.length ||
        company.publicSources?.length ||
        company.laborProceedings?.length) ? (
        <section className="rounded-2xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/60 dark:bg-indigo-950/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-black text-indigo-950 dark:text-indigo-100">
              {realPublicReviews.length > 0
                ? `Amostra interna em formação (${realPublicReviews.length} ${
                    realPublicReviews.length === 1 ? "relato real" : "relatos reais"
                  }) — exibindo média externa consolidada como referência principal para ${company.name}.`
                : `Sem avaliações reais suficientes para calcular uma nota interna de ${company.name}.`}
            </p>
            <p className="text-xs text-indigo-900/80 dark:text-indigo-300">
              Relatos de demonstração não entram na nota nem nos rankings. Dados cadastrais, unidades, benefícios, faixas públicas e registros do MPT-SC estão disponíveis abaixo e na aba Dossiê &amp; Fontes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleSelectTab("dossier")}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 cursor-pointer whitespace-nowrap"
          >
            Abrir Dossiê &amp; Fontes
          </button>
        </section>
      ) : null}

      {/* Possible Duplicate / Related Profile Notice */}
      {company.possibleDuplicates && company.possibleDuplicates.length > 0 && (
        <section className="rounded-2xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/60 dark:bg-amber-950/40 p-4 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-950 dark:text-amber-100 space-y-1">
            <p className="font-extrabold">Perfis societários ou marcas relacionadas mapeadas sem fusão automática:</p>
            {company.possibleDuplicates.map((dup, idx) => (
              <p key={idx}>
                <strong>{dup.relatedName}</strong> — {dup.reason}. {dup.note}
              </p>
            ))}
          </div>
        </section>
      )}

      {/* TAB 1: REVIEWS */}
      {activeTab === "reviews" && (
        <div className="space-y-6">
          {realPublicReviews.length < MIN_INTERNAL_REVIEWS_FOR_PRIMARY_SCORE && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-50">
                      Notas e Evidências em Portais Públicos
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      Consolidação de avaliações verificadas externamente enquanto a empresa aguarda os primeiros relatos diretos no Empregômetro.
                    </p>
                  </div>
                </div>

                {validExternalBenchmarks.length > 0 ? (
                  <div className="space-y-3">
                    {validExternalBenchmarks.map((bench) => {
                      const benchUrl = safeExternalUrl(bench.sourceUrl || undefined);
                      return (
                        <div
                          key={bench.source}
                          className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <span className="font-black text-sm text-slate-900 dark:text-slate-100">{bench.source}</span>
                              {bench.reviewCountLabel && (
                                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 ml-2">
                                  ({bench.reviewCountLabel})
                                </span>
                              )}
                            </div>
                            <span className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300 text-sm font-black tabular-nums">
                              {bench.rating.toFixed(1)} / 5.0
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                            {bench.summary}
                          </p>
                          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            <span>{bench.profileScope}</span>
                            {benchUrl && (
                              <a
                                href={benchUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-bold"
                              >
                                <span>Consultar fonte</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Empresa sem avaliações numéricas em portais públicos (Indeed, InfoJobs, Glassdoor ou GPTW).
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Para manter integridade documental, nenhuma nota numérica é estimada ou inventada. Veja abaixo ou no Dossiê os registros oficiais (CNPJ, unidades e ações no MPT-SC/TRT-12, quando houver).
                    </p>
                    {company.laborProceedings && company.laborProceedings.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                        <p className="text-xs font-extrabold text-amber-800 dark:text-amber-300">
                          Registro trabalhista oficial ({company.laborProceedings[0].organOrCourt}):
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-300">{company.laborProceedings[0].summary}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <h3 className="text-lg font-black text-slate-900 dark:text-slate-50">
                      Salários &amp; Benefícios Mapeados
                    </h3>
                    {researchedSpan && (
                      <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {researchedSpan.count} cargos
                      </span>
                    )}
                  </div>

                  {company.researchedSalaries && company.researchedSalaries.length > 0 ? (
                    <div className="space-y-2">
                      {company.researchedSalaries.slice(0, 4).map((sal, idx) => (
                        <div
                          key={`${sal.role}-${idx}`}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs"
                        >
                          <span className="font-bold text-slate-800 dark:text-slate-100 truncate">{sal.role}</span>
                          <span className="font-black text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                            {sal.salaryMin && sal.salaryMax
                              ? `R$ ${sal.salaryMin.toLocaleString("pt-BR")}–${sal.salaryMax.toLocaleString("pt-BR")}`
                              : sal.monthlySalary
                              ? `R$ ${sal.monthlySalary.toLocaleString("pt-BR")}`
                              : "A combinar"}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Faixas salariais públicas ainda não divulgadas para esta empresa. Compartilhe seu salário atual ou anterior de forma anônima.
                    </p>
                  )}

                  {company.formalBenefits && company.formalBenefits.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {company.formalBenefits.slice(0, 6).map((b, idx) => (
                        <span
                          key={`${b.name}-${idx}`}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200 text-[11px] font-bold"
                        >
                          {b.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleSelectTab("salaries")}
                    className="flex-1 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    Ver Salários ({company.researchedSalaries?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenNewReviewForCompany(company.id, "salary")}
                    className="px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    Informar salário
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTab("dossier")}
                    className="px-3.5 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-900 dark:text-indigo-200 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    Dossiê Completo
                  </button>
                </div>
              </div>
            </section>
          )}
          {!(realPublicReviews.length === 0 && company.ratingsCount === 0) && (
          <>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
              <span>
                Base analítica: <strong>{sampleSufficiency.sampleCount}</strong>{" "}
                {sampleSufficiency.sampleCount === 1 ? "relato real aprovado" : "relatos reais aprovados"}
              </span>
              <span>
                Período analisado: <strong>{sampleSufficiency.periodLabel}</strong>
              </span>
              <span>
                Critérios preenchidos:{" "}
                <strong>
                  {sampleSufficiency.activeCriteriaCount}/{sampleSufficiency.totalCriteriaCount}
                </strong>
              </span>
            </div>
            {sampleSufficiency.limitationNotice && (
              <span className="inline-flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-bold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{sampleSufficiency.limitationNotice}</span>
              </span>
            )}
          </div>

          <CompanyAnalyticsBento
            company={company}
            comparableCompanies={comparableCompanies}
            compareCompanyId={compareCompanyId}
            onChangeCompareCompanyId={setCompareCompanyId}
            compareCompany={compareCompany}
            overallTone={overallTone}
            pillarMetrics={pillarMetrics}
            dimensionFocus={dimensionFocus}
            onToggleDimensionFocus={(key) =>
              setDimensionFocus((prev) => (prev === key ? null : key))
            }
            ratingDistribution={ratingDistribution}
            starFilter={starFilter}
            onToggleStarFilter={setStarFilter}
            workforceStats={workforceStats}
            analyticsPanelMode={analyticsPanelMode}
            onChangeAnalyticsPanelMode={setAnalyticsPanelMode}
            historyInfo={historyInfo}
            displayScore={displayScore}
            availableYears={availableYears}
            publicReviews={publicReviews}
            yearFilter={yearFilter}
            onToggleYearFilter={(yr) =>
              setYearFilter((prev) => (prev === yr ? "" : yr))
            }
            departmentBreakdown={departmentBreakdown}
            departmentFilter={departmentFilter}
            onChangeDepartmentFilter={setDepartmentFilter}
            shiftBreakdown={shiftBreakdown}
            shiftFilter={shiftFilter}
            onChangeShiftFilter={setShiftFilter}
          />

          {/* NLP Text Sentiment Thermometer */}
          <SentimentThermometer
            companyName={company.name}
            summary={sentimentSummary}
            activePolarity={textSentimentFilter}
            onSelectPolarity={setTextSentimentFilter}
            onSelectKeyword={(term) => setKeywordQuery((prev) => (prev === term ? "" : term))}
          />
          </>
          )}

          {/* Bento Row 3: Consolidated Digest (7 cols) + Unified Pros & Cons (5 cols) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className={company.pros.length > 0 || company.cons.length > 0 ? "lg:col-span-7" : "lg:col-span-12"}>
              <CompanyDigestCard company={company} reviews={realPublicReviews} />
            </div>

            {(company.pros.length > 0 || company.cons.length > 0) && (
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {company.pros.length > 0 && (
                  <div className="p-5 sm:p-6 space-y-2.5">
                    <h3 className="font-extrabold text-sm sm:text-base text-emerald-900 dark:text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Principais Pontos Positivos</span>
                    </h3>
                    <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                      {company.pros.map((pro, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 shrink-0" />
                          <span>{pro}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {company.cons.length > 0 && (
                  <div className="p-5 sm:p-6 space-y-2.5">
                    <h3 className="font-extrabold text-sm sm:text-base text-rose-950 dark:text-rose-300 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span>Principais Pontos de Atenção</span>
                    </h3>
                    <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                      {company.cons.map((con, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-2 shrink-0" />
                          <span>{con}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Rotating Showcase (shown when company has real VIP review integrated into regular rotation) */}
          {realPublicReviews.length > 1 && realPublicReviews.some((r) => Boolean(r.isVip)) && (
            <div className="pt-2">
              <ReviewShowcaseCarousel
                reviews={realPublicReviews}
                title={`Vitrine Rotativa · ${company.name}`}
                subtitle="Relatos reais da equipe em sequência rotativa com destaque VIP integrado sem prioridade fixa."
                userVotes={userReviewVotes}
                onOpenReportModal={onOpenReportModal}
                repliesByReviewId={repliesByReviewId}
                getAuthorStats={(rev) => resolvedContributorIndex.getForReview(rev)}
                getReplyStats={(rpl) => resolvedContributorIndex.getForReply(rpl)}
                onReplyAdded={onReplyAdded}
                onReplyDeleted={onReplyDeleted}
                onReviewUpdated={onReviewUpdated}
              />
            </div>
          )}

          {/* Faceted Reviews List with Topic Chips, Keyword Search, Active Filter Chips */}
          <section id="depoimentos-lista" className="space-y-5 pt-2 scroll-mt-24">
            <div className="space-y-4 border-b border-slate-200 dark:border-slate-800 pb-5">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
                    Depoimentos e Vitrine da Empresa
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                    Exibindo {filteredReviews.length} de {publicReviews.length} registros ({realPublicReviews.length} reais
                    {simulatedPublicReviews.length > 0 ? ` · ${simulatedPublicReviews.length} relatos simulados` : ""})
                    {selectedEstablishment
                      ? ` · Escopo exclusivo da unidade: ${selectedEstablishment.unitName} (${selectedEstablishment.city}/${selectedEstablishment.state})`
                      : ""}
                    {reviewsWithDiscussionsCount > 0
                      ? ` · ${reviewsWithDiscussionsCount} com discussão nos comentários`
                      : ""}
                    {starFilter !== null ? ` · Filtro: ${starFilter} estrelas` : ""}
                  </p>
                </div>

                {/* Keyword Search Input inside Reviews */}
                <div className="relative w-full lg:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={keywordQuery}
                    onChange={(e) => setKeywordQuery(e.target.value)}
                    placeholder="Buscar termo (ex: PLR, fretado, turno)..."
                    aria-label="Buscar nos depoimentos da empresa"
                    className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  {keywordQuery && (
                    <button
                      type="button"
                      onClick={() => setKeywordQuery("")}
                      aria-label="Limpar termo buscado"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Dynamic Topic Chips ("Temas em destaque") */}
              {topicCounts.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-500 dark:text-slate-400">Temas em destaque:</span>
                  {topicCounts.map((topic) => {
                    const active = topicFilter === topic.id;
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setTopicFilter((prev) => (prev === topic.id ? "" : topic.id))
                        }
                        className={`px-3 py-1.5 rounded-lg border font-bold tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-600 hover:bg-blue-50/50 dark:hover:bg-blue-950/40"
                        }`}
                      >
                        {topic.label} ({topic.count})
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Primary + Faceted Filter Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {simulatedPublicReviews.length > 0 && (
                  <div className="inline-flex rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/40 p-0.5">
                    {[
                      { id: "all", label: "Todos" },
                      { id: "real", label: `Reais (${realPublicReviews.length})` },
                      { id: "simulated", label: `Simulados (${simulatedPublicReviews.length})` },
                    ].map((orig) => (
                      <button
                        key={orig.id}
                        type="button"
                        onClick={() => setReviewOriginFilter(orig.id as "all" | "real" | "simulated")}
                        className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          reviewOriginFilter === orig.id
                            ? "bg-amber-600 text-white"
                            : "text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/50"
                        }`}
                      >
                        {orig.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
                  {[
                    { id: "all", label: "Todas" },
                    { id: "current", label: "Atuais" },
                    { id: "former", label: "Ex-funcionários" },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setReviewFilter(f.id as "all" | "current" | "former")}
                      className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        reviewFilter === f.id
                          ? "bg-blue-600 text-white"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
                  {[
                    { id: "all", label: "Todas notas" },
                    { id: "positive", label: "Positivas" },
                    { id: "critical", label: "Críticas" },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSentimentFilter(s.id as "all" | "positive" | "critical")}
                      className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        sentimentFilter === s.id
                          ? "bg-slate-900 dark:bg-blue-600 text-white"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                {companyEstablishments.length > 0 && (
                  <select
                    aria-label="Filtrar por unidade ou estabelecimento"
                    value={selectedEstablishmentId}
                    onChange={(e) => setSelectedEstablishmentId(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer max-w-[230px]"
                  >
                    <option value="">Unidade: Consolidado ({companyEstablishments.length})</option>
                    {companyEstablishments.map((est) => (
                      <option key={est.id} value={est.id}>
                        {est.unitName} — {est.city}/{est.state}
                      </option>
                    ))}
                  </select>
                )}

                {departmentBreakdown.length > 0 && (
                  <select
                    aria-label="Filtrar por setor"
                    value={departmentFilter}
                    onChange={(e) => setDepartmentFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer max-w-[190px]"
                  >
                    <option value="">Setor: Todos</option>
                    {departmentBreakdown.map((d) => (
                      <option key={d.label} value={d.label}>
                        {d.label} ({d.count})
                      </option>
                    ))}
                  </select>
                )}

                {shiftBreakdown.length > 0 && (
                  <select
                    aria-label="Filtrar por turno"
                    value={shiftFilter}
                    onChange={(e) => setShiftFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer max-w-[180px]"
                  >
                    <option value="">Turno: Todos</option>
                    {shiftBreakdown.map((s) => (
                      <option key={s.label} value={s.label}>
                        {s.label} ({s.count})
                      </option>
                    ))}
                  </select>
                )}

                {reviewsWithDiscussionsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setDiscussionOnly((prev) => !prev)}
                    aria-pressed={discussionOnly}
                    className={`px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                      discussionOnly
                        ? "bg-indigo-700 border-indigo-700 text-white"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200"
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Com discussão ({reviewsWithDiscussionsCount})</span>
                  </button>
                )}

                <select
                  aria-label="Ordenar avaliações"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        | "helpful"
                        | "recent"
                        | "highest"
                        | "lowest"
                        | "most_discussed"
                    )
                  }
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <option value="helpful">Mais úteis</option>
                  <option value="most_discussed">Mais comentadas</option>
                  <option value="recent">Mais recentes</option>
                  <option value="highest">Maior nota</option>
                  <option value="lowest">Menor nota</option>
                </select>
              </div>

              {/* Removable Active Filter Chips Bar */}
              {activeFilterChips.length > 0 && (
                <div
                  aria-label="Filtros ativos nos depoimentos"
                  className="flex flex-wrap items-center gap-1.5 pt-1 text-xs"
                >
                  <span className="font-bold text-slate-500 dark:text-slate-400 mr-1">Filtros ativos:</span>
                  {activeFilterChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={chip.onRemove}
                      aria-label={`Remover filtro ${chip.label}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 font-bold cursor-pointer whitespace-nowrap"
                    >
                      <span>{chip.label}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={resetReviewFilters}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <FilterX className="w-3.5 h-3.5" />
                    <span>Limpar todos</span>
                  </button>
                </div>
              )}
            </div>

            {filteredReviews.length > 0 ? (
              <div className="space-y-4">
                {filteredReviews.slice(0, visibleReviews).map((rev) => (
                  <ReviewCard
                    key={rev.id}
                    review={rev}
                    companySlug={company.slug}
                    initialUserVote={userReviewVotes[rev.id] || null}
                    highlighted={highlightedReviewId === rev.id}
                    highlightedDimension={dimensionFocus}
                    highlightKeyword={keywordQuery}
                    onFilterByDepartment={(dept) =>
                      setDepartmentFilter((prev) => (prev === dept ? "" : dept))
                    }
                    onFilterByShift={(sh) =>
                      setShiftFilter((prev) => (prev === sh ? "" : sh))
                    }
                    onOpenReportModal={onOpenReportModal}
                    replies={repliesByReviewId?.get(rev.id)}
                    authorStats={resolvedContributorIndex.getForReview(rev)}
                    getReplyStats={(rpl) => resolvedContributorIndex.getForReply(rpl)}
                    onReplyAdded={onReplyAdded}
                    onReplyDeleted={onReplyDeleted}
                    onReviewUpdated={onReviewUpdated}
                  />
                ))}
                {visibleReviews < filteredReviews.length && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setVisibleReviews((prev) => prev + 8)}
                      className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <span>Mostrar mais avaliações ({filteredReviews.length - visibleReviews} restantes)</span>
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <EmptyState
                icon={Building2}
                title={
                  hasActiveReviewFilter
                    ? "Nenhuma avaliação encontrada neste filtro"
                    : `Ainda não há avaliações diretas para ${company.name}`
                }
                description={
                  hasActiveReviewFilter
                    ? `Tente limpar os filtros ativos ou publique um novo relato sobre a ${company.name}.`
                    : `Compartilhe como é trabalhar na ${company.name} ou contribua com faixa salarial e relato de entrevista.`
                }
                actionLabel="Publicar Avaliação Anônima"
                onAction={() => onOpenNewReviewForCompany(company.id, "review")}
                secondaryActionLabel={hasActiveReviewFilter ? "Limpar Filtros" : "Informar Salário Anônimo"}
                onSecondaryAction={
                  hasActiveReviewFilter
                    ? resetReviewFilters
                    : () => onOpenNewReviewForCompany(company.id, "salary")
                }
              />
            )}
          </section>
        </div>
      )}

      {/* TAB 2: SALARIES */}
      {activeTab === "salaries" && (
        <CompanySalariesTab
          company={company}
          publicSalaries={publicSalaries}
          allSalaries={allSalaries}
          comparableCompanies={comparableCompanies}
          votedIds={votedIds}
          onOpenNewSalary={() => onOpenNewReviewForCompany(company.id, "salary")}
          onVoteSalary={handleVoteSalary}
        />
      )}

      {/* TAB 3: INTERVIEWS */}
      {activeTab === "interviews" && (
        <CompanyInterviewsTab
          company={company}
          publicInterviews={publicInterviews}
          votedIds={votedIds}
          onOpenNewInterview={() => onOpenNewReviewForCompany(company.id, "interview")}
          onVoteInterview={handleVoteInterview}
        />
      )}

      {/* TAB 4: BLUEPRINT DOSSIER & PUBLIC SOURCES */}
      {activeTab === "dossier" && (
        <CompanyDossierTab
          company={company}
          parentGroup={parentGroup}
          companyEstablishments={companyEstablishments}
          onOpenNewReview={() => onOpenNewReviewForCompany(company.id, "review")}
        />
      )}

      {/* Cross-Discovery Strip: Other Companies in Same City or Segment */}
      {relatedCompanies.length > 0 && (
        <section className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
                Outras empresas em {company.cityName} ({company.state}) e no setor {company.segment}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Continue explorando empregadores na mesma região ou segmento de atuação.
              </p>
            </div>
            <Link
              to={`/explorar?uf=${encodeURIComponent(company.state)}&cidade=${encodeURIComponent(company.cityName)}`}
              className="text-sm font-bold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              <MapPin className="w-4 h-4" />
              <span>Explorar {company.cityName} no mapa</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {relatedCompanies.map((rel) => (
              <CompanyCard
                key={rel.id}
                company={rel}
                onClick={onSelectCompany}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
