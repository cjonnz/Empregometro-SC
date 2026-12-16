import React, { useEffect, useMemo, useState } from "react";
import { Company, Review, ReviewReply } from "../types";
import { ReviewCard } from "./ReviewCard";
import type { ContributorStats } from "../lib/contributorBadges";
import {
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Building2,
} from "lucide-react";

interface ReviewShowcaseCarouselProps {
  reviews: Review[];
  title?: string;
  subtitle?: string;
  autoAdvanceMs?: number;
  showCompanyHeader?: boolean;
  companiesById?: Map<string, Company>;
  onSelectCompany?: (companySlugOrId: string) => void;
  userVotes?: Record<string, "helpful" | "unhelpful">;
  onOpenReportModal: (review: Review) => void;
  repliesByReviewId?: Map<string, ReviewReply[]> | Record<string, ReviewReply[]>;
  getAuthorStats?: (review: Review) => ContributorStats | null;
  getReplyStats?: (reply: ReviewReply) => ContributorStats | null;
  onReplyAdded?: (reply: ReviewReply) => void;
  onReplyDeleted?: (replyId: string) => void;
  onReviewUpdated?: (updated: Review) => void;
}

/**
 * Monta uma sequência de rotação equilibrada que integra avaliações VIP
 * naturalmente ao fluxo sem fixar o item VIP permanentemente na 1ª posição.
 */
export function buildShowcaseSequence(reviews: Review[], maxItems = 6): Review[] {
  const approved = reviews
    .filter((r) => r.status === "approved" && !r.isSimulated && !r.excludedFromMetrics)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  if (approved.length <= 1) return approved;

  const vipPool = approved.filter((r) => Boolean(r.isVip));
  const regularPool = approved.filter((r) => !r.isVip);

  if (vipPool.length === 0 || regularPool.length === 0) {
    return approved.slice(0, maxItems);
  }

  const selectedRegulars = regularPool.slice(0, Math.max(1, maxItems - vipPool.length));
  const selectedVips = vipPool.slice(0, Math.max(1, maxItems - selectedRegulars.length));

  // Intercala VIP após a primeira avaliação regular para que nunca fique preso na posição #1
  const sequence: Review[] = [];
  let rIdx = 0;
  let vIdx = 0;

  while (sequence.length < maxItems && (rIdx < selectedRegulars.length || vIdx < selectedVips.length)) {
    if (rIdx < selectedRegulars.length) {
      sequence.push(selectedRegulars[rIdx++]);
    }
    if (sequence.length < maxItems && vIdx < selectedVips.length) {
      sequence.push(selectedVips[vIdx++]);
    }
    if (sequence.length < maxItems && rIdx < selectedRegulars.length) {
      sequence.push(selectedRegulars[rIdx++]);
    }
  }

  return sequence;
}

export const ReviewShowcaseCarousel: React.FC<ReviewShowcaseCarouselProps> = ({
  reviews,
  title = "Vitrine de Avaliações em Rotação",
  subtitle = "Relatos reais em sequência rotativa com destaque VIP integrado sem prioridade fixa.",
  autoAdvanceMs = 7000,
  showCompanyHeader = false,
  companiesById,
  onSelectCompany,
  userVotes = {},
  onOpenReportModal,
  repliesByReviewId = {},
  getAuthorStats,
  getReplyStats,
  onReplyAdded,
  onReplyDeleted,
  onReviewUpdated,
}) => {
  const sequence = useMemo(() => buildShowcaseSequence(reviews, 6), [reviews]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovering, setIsHovering] = useState(false);
  const [isFocusedWithin, setIsFocusedWithin] = useState(false);

  const safeIndex = sequence.length > 0 ? activeIndex % sequence.length : 0;
  const activeReview = sequence[safeIndex];
  const isRotationPaused = isHovering || isFocusedWithin;

  useEffect(() => {
    if (activeIndex >= sequence.length && sequence.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, sequence.length]);

  useEffect(() => {
    if (sequence.length <= 1 || isRotationPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % sequence.length);
    }, autoAdvanceMs);
    return () => window.clearInterval(timer);
  }, [sequence.length, isRotationPaused, autoAdvanceMs]);

  if (sequence.length === 0 || !activeReview) {
    return null;
  }

  const company = companiesById?.get(activeReview.companyId);

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + sequence.length) % sequence.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % sequence.length);
  };

  const handleSelectSlide = (idx: number) => {
    setActiveIndex(idx);
  };

  return (
    <section
      aria-label={title}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
      onFocus={() => setIsFocusedWithin(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocusedWithin(false);
        }
      }}
      className="space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {title}
            </h3>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
              ({safeIndex + 1} de {sequence.length})
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
        </div>

        {sequence.length > 1 && (
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Avaliação anterior na rotação"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Anterior</span>
            </button>

            <button
              type="button"
              onClick={handleNext}
              aria-label="Próxima avaliação na rotação"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <span>Próxima</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {showCompanyHeader && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex-wrap">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
            <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>{company?.name || activeReview.companyName}</span>
            {company && (
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                · {company.cityName} ({company.state})
              </span>
            )}
          </div>
          {onSelectCompany && (
            <button
              type="button"
              onClick={() => onSelectCompany(company?.slug || activeReview.companyId)}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Ver perfil da empresa</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      <div key={activeReview.id} className="animate-showcase-enter">
        <ReviewCard
          review={activeReview}
          companySlug={company?.slug}
          initialUserVote={userVotes[activeReview.id]}
          onOpenReportModal={onOpenReportModal}
          replies={
            repliesByReviewId instanceof Map
              ? repliesByReviewId.get(activeReview.id) || []
              : repliesByReviewId?.[activeReview.id] || []
          }
          authorStats={getAuthorStats ? getAuthorStats(activeReview) : null}
          getReplyStats={getReplyStats}
          onReplyAdded={onReplyAdded}
          onReplyDeleted={onReplyDeleted}
          onReviewUpdated={onReviewUpdated}
        />
      </div>

      {sequence.length > 1 && (
        <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Selecionar avaliação na vitrine">
            {sequence.map((item, idx) => {
              const isActive = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Ir para avaliação ${idx + 1} de ${sequence.length}${
                    item.isVip ? " (VIP)" : ""
                  }`}
                  onClick={() => handleSelectSlide(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    isActive
                      ? "w-7 bg-blue-600 dark:bg-blue-400"
                      : "w-3 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400"
                  }`}
                />
              );
            })}
          </div>

          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {isRotationPaused
              ? "Rotação pausada durante a leitura"
              : "Rotação automática ativa (pausa ao interagir)"}
          </span>
        </div>
      )}
    </section>
  );
};
