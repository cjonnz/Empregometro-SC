import React, { useState, useEffect } from "react";
import { Review, ReviewReply } from "../types";
import { StarRating } from "./StarRating";
import { EditReviewModal } from "./EditReviewModal";
import {
  ThumbsUp,
  ThumbsDown,
  Flag,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Clock,
  Briefcase,
  Layers,
  MessageSquare,
  Pencil,
  History,
  Send,
  Trash2,
  X,
  PenLine,
  Crown,
  Calendar,
  Wallet,
  Info,
} from "lucide-react";
import {
  voteOnReviewAtomic,
  createReviewReplyInFirestore,
  deleteOwnReviewReplyInFirestore,
  getAuthHeaders,
} from "../lib/firebase";
import { maskRealName } from "../lib/security";
import { runDeterministicContentModeration } from "../lib/moderation";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import type { ContributorStats } from "../lib/contributorBadges";
import { STANDARD_13_CRITERIA } from "../lib/companyMetrics";
import { Award } from "lucide-react";

export type ReviewDimensionKey = keyof Review["categoryRatings"];

interface ReviewCardProps {
  review: Review;
  companySlug?: string;
  initialUserVote?: "helpful" | "unhelpful";
  onOpenReportModal: (review: Review) => void;
  highlighted?: boolean;
  highlightedDimension?: ReviewDimensionKey | null;
  highlightKeyword?: string;
  onFilterByDepartment?: (dept: string) => void;
  onFilterByShift?: (shift: string) => void;
  replies?: ReviewReply[];
  authorStats?: ContributorStats | null;
  getReplyStats?: (reply: ReviewReply) => ContributorStats | null;
  onReplyAdded?: (reply: ReviewReply) => void;
  onReplyDeleted?: (replyId: string) => void;
  onReviewUpdated?: (updated: Review) => void;
}

function getSentimentConfig(rating: number) {
  if (rating >= 4) {
    return {
      label: "Positiva",
      badgeClass:
        "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300",
      avatarClass: "bg-emerald-700 text-white",
    };
  }
  if (rating >= 3) {
    return {
      label: "Equilibrada",
      badgeClass:
        "bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300",
      avatarClass: "bg-amber-600 text-white",
    };
  }
  return {
    label: rating === 0 ? "Crítica (0)" : "Crítica",
    badgeClass:
      "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300",
    avatarClass: "bg-rose-700 text-white",
  };
}

function getBarColor(score: number): string {
  if (score >= 4) return "bg-emerald-500";
  if (score >= 2.8) return "bg-amber-500";
  return "bg-rose-500";
}

function renderHighlightedText(text: string, keyword?: string): React.ReactNode {
  const clean = (keyword || "").trim();
  if (!clean || clean.length < 2) return text;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(regex);
  if (parts.length <= 1) return text;
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="bg-amber-200/80 text-slate-950 rounded px-0.5 font-semibold">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const ReviewCard: React.FC<ReviewCardProps> = ({
  review: initialReview,
  initialUserVote,
  onOpenReportModal,
  highlighted = false,
  highlightedDimension = null,
  highlightKeyword = "",
  onFilterByDepartment,
  onFilterByShift,
  replies: propReplies,
  authorStats = null,
  getReplyStats,
  onReplyAdded,
  onReplyDeleted,
  onReviewUpdated,
}) => {
  const { t, language } = useLanguage();
  const { currentUser, openAuthModal, showToast } = useAuth();
  const [review, setReview] = useState<Review>(initialReview);
  const [voted, setVoted] = useState<"helpful" | "unhelpful" | null>(initialUserVote ?? null);
  const [voting, setVoting] = useState(false);

  // Edit & Change History state
  const [isEditingOpen, setIsEditingOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // Community replies state
  const [localReplies, setLocalReplies] = useState<ReviewReply[]>(propReplies || []);
  const [repliesOpen, setRepliesOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replyRole, setReplyRole] = useState("");
  const [replyStatus, setReplyStatus] = useState<"current" | "former" | "">("");
  const [submittingReply, setSubmittingReply] = useState(false);
  const [replyError, setReplyError] = useState("");
  const [deletingReplyId, setDeletingReplyId] = useState<string | null>(null);
  const replyInputRef = React.useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setReview(initialReview);
  }, [initialReview]);

  useEffect(() => {
    setVoted(initialUserVote ?? null);
  }, [initialUserVote, initialReview.id]);

  useEffect(() => {
    if (propReplies) {
      setLocalReplies(propReplies);
    }
  }, [propReplies]);

  useEffect(() => {
    if (currentUser?.jobTitle && !replyRole) {
      setReplyRole(currentUser.jobTitle);
    }
  }, [currentUser?.jobTitle]);

  useEffect(() => {
    if (!isHistoryOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsHistoryOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isHistoryOpen]);

  const handleVote = async (isHelpful: boolean) => {
    if (voted || voting) return;
    if (!currentUser) {
      showToast("Entre com sua conta para registrar seu voto de utilidade.", "info");
      openAuthModal();
      return;
    }
    if (currentUser.isSuspended) {
      showToast("Sua conta está suspensa pela moderação e não pode registrar votos.", "error");
      return;
    }

    setVoting(true);
    try {
      await voteOnReviewAtomic(review.id, currentUser.id, isHelpful ? "helpful" : "unhelpful");
      setReview((prev) => ({
        ...prev,
        helpfulCount: isHelpful ? prev.helpfulCount + 1 : prev.helpfulCount,
        unhelpfulCount: !isHelpful ? prev.unhelpfulCount + 1 : prev.unhelpfulCount,
      }));
      setVoted(isHelpful ? "helpful" : "unhelpful");
      showToast("Voto contabilizado.", "success");
    } catch (err: any) {
      if (err?.message === "ALREADY_VOTED") {
        setVoted("helpful");
        showToast("Você já avaliou a utilidade deste relato.", "info");
      } else if (err?.message === "NOT_SYNCED_YET") {
        showToast("Este relato de catálogo ainda aguarda publicação na nuvem pelo administrador.", "info");
      } else {
        showToast("Não foi possível registrar seu voto agora.", "error");
      }
    } finally {
      setVoting(false);
    }
  };

  const handleSubmitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    setReplyError("");

    if (!currentUser) {
      openAuthModal();
      return;
    }
    if (currentUser.isSuspended) {
      setReplyError("Sua conta está suspensa e não pode enviar respostas.");
      return;
    }

    const trimmed = replyText.trim();
    if (trimmed.length < 5) {
      setReplyError("Escreva uma resposta com pelo menos 5 caracteres.");
      return;
    }

    const localMod = runDeterministicContentModeration({
      title: replyRole.trim() || "Resposta da comunidade",
      pros: trimmed,
      cons: "",
    });
    if (!localMod.approved) {
      setReplyError(localMod.reason);
      return;
    }

    setSubmittingReply(true);
    try {
      const authHeaders = await getAuthHeaders();
      const modRes = await fetch("/api/content-check", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          type: "reply",
          content: trimmed,
          ...(replyRole.trim() ? { role: replyRole.trim() } : {}),
        }),
      });
      const modPayload = await modRes.json().catch(() => null);
      if (!modRes.ok || !modPayload || modPayload.approved !== true) {
        setReplyError(
          modPayload?.reason ||
            modPayload?.error ||
            "Sua resposta não passou na verificação automática."
        );
        setSubmittingReply(false);
        return;
      }

      const isAdminUser = currentUser.role === "admin";
      const nextReplyStatus = isAdminUser ? "approved" : "pending";

      const created = await createReviewReplyInFirestore({
        reviewId: review.id,
        companyId: review.companyId,
        authorUid: currentUser.id,
        userDisplayName: maskRealName(currentUser.realName),
        ...(replyRole.trim() ? { userRole: replyRole.trim() } : {}),
        ...(replyStatus ? { employeeStatus: replyStatus } : {}),
        content: trimmed,
        status: nextReplyStatus,
      });

      setLocalReplies((prev) => [...prev, created]);
      if (onReplyAdded) onReplyAdded(created);
      setReplyText("");
      setReplyError("");
      showToast(
        nextReplyStatus === "approved"
          ? "Resposta publicada na discussão desta avaliação."
          : modPayload?.pendingManualReview
          ? "Resposta registrada em fila de moderação manual (fail-closed) e visível apenas para você até revisão."
          : "Resposta enviada para análise da moderação antes da exibição pública.",
        "success"
      );
    } catch (err: any) {
      if (err?.message === "NOT_SYNCED_YET") {
        setReplyError("Este relato de catálogo ainda aguarda sincronização na nuvem para receber respostas.");
      } else {
        setReplyError("Não foi possível enviar sua resposta agora. Tente novamente.");
      }
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleDeleteReply = async (replyId: string) => {
    if (!currentUser) return;
    setDeletingReplyId(replyId);
    try {
      await deleteOwnReviewReplyInFirestore(replyId, currentUser.id);
      setLocalReplies((prev) => prev.filter((r) => r.id !== replyId));
      if (onReplyDeleted) onReplyDeleted(replyId);
      showToast("Resposta removida.", "info");
    } catch {
      showToast("Não foi possível remover a resposta.", "error");
    } finally {
      setDeletingReplyId(null);
    }
  };

  const localeMap = { pt: "pt-BR", en: "en-US", es: "es-ES" };
  const locale = localeMap[language] || "pt-BR";
  const formattedDate = new Date(review.createdAt).toLocaleDateString(locale, {
    month: "short",
    year: "numeric",
  });

  const formattedEditedDate = review.editedAt
    ? new Date(review.editedAt).toLocaleDateString(locale, {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : null;

  const isAuthor = Boolean(currentUser?.id && currentUser.id === review.userId);
  const hasEdits = Boolean(review.isEdited || (review.editHistory && review.editHistory.length > 0));
  const sentiment = getSentimentConfig(review.generalRating);

  const visibleReplies = [...localReplies]
    .filter(
      (r) =>
        r.status === "approved" ||
        (currentUser?.id && r.authorUid === currentUser.id) ||
        currentUser?.role === "admin"
    )
    .sort((a, b) => {
      const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    });

  const latestReply = visibleReplies.length > 0 ? visibleReplies[visibleReplies.length - 1] : null;

  const handleQuoteReply = (target: ReviewReply) => {
    const mentionPrefix = `@${target.userDisplayName} (${target.userRole || "Colaborador"}): `;
    setRepliesOpen(true);
    setReplyText((prev) => {
      if (prev.trim().startsWith(mentionPrefix.trim())) return prev;
      return prev.trim() ? `${mentionPrefix}${prev}` : mentionPrefix;
    });
    window.setTimeout(() => {
      replyInputRef.current?.focus();
    }, 30);
  };

  const isProsOptOut = Boolean(review.prosOptOut || review.pros === "Prefiro não opinar");
  const isConsOptOut = Boolean(review.consOptOut || review.cons === "Prefiro não opinar");

  const categories: Array<{
    key: ReviewDimensionKey;
    label: string;
    score: number;
  }> = [
    { key: "salario", label: t("shortSalario"), score: review.categoryRatings?.salario ?? review.generalRating },
    { key: "beneficios", label: t("shortBeneficios"), score: review.categoryRatings?.beneficios ?? review.generalRating },
    { key: "ambiente", label: t("shortAmbiente"), score: review.categoryRatings?.ambiente ?? review.generalRating },
    { key: "lideranca", label: t("shortLideranca"), score: review.categoryRatings?.lideranca ?? review.generalRating },
    { key: "crescimento", label: t("shortCrescimento"), score: review.categoryRatings?.crescimento ?? review.generalRating },
    { key: "seguranca", label: t("shortSeguranca"), score: review.categoryRatings?.seguranca ?? review.generalRating },
  ];

  const deptValue = review.department || "Geral";
  const shiftValue = review.workShift || "Diurno / Comercial";
  const shiftDisplay = review.workShiftDetail || shiftValue;
  const isVip = Boolean(review.isVip);
  const isSimulated = Boolean(review.isSimulated || review.excludedFromMetrics);
  const unratedSet = new Set(review.unratedPillars || []);

  return (
    <article
      id={`review-${review.id}`}
      data-vip-review={isVip ? "true" : undefined}
      data-simulated-review={isSimulated ? "true" : undefined}
      className={`p-6 sm:p-7 rounded-2xl border space-y-5 text-slate-900 dark:text-slate-100 transition-colors ${
        highlighted
          ? "bg-white dark:bg-slate-900 border-blue-500 ring-2 ring-blue-200 dark:ring-blue-900"
          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
      }`}
    >
      {/* Simulated Showcase Warning Banner */}
      {isSimulated && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-extrabold">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              RELATO SIMULADO — CONTEÚDO DEMONSTRATIVO, NÃO É DEPOIMENTO REAL.
              {review.simulationNotice ? ` ${review.simulationNotice}` : ""}
            </span>
          </div>
          {review.reliabilityGrade && (
            <span className="px-2 py-0.5 rounded bg-white/80 dark:bg-slate-900 border border-amber-300 dark:border-amber-700 font-bold text-[11px]">
              Confiabilidade {review.reliabilityGrade}
            </span>
          )}
        </div>
      )}

      {/* Author Moderation Banner when viewing own pending review */}
      {isAuthor && review.status === "pending" && (
        <div className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center gap-2">
          <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>Sua avaliação está em análise pela moderação antes da exibição pública.</span>
        </div>
      )}

      {/* Header: Prominent Role, Employee Status & Shift + Rating Anchor */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl font-black text-base flex items-center justify-center shrink-0 ${sentiment.avatarClass}`}
          >
            {review.userDisplayName.charAt(0)}
          </div>

          <div className="space-y-2 min-w-0">
            {/* Prominent Role, Sector (clickable if wired), Status (Atual vs Ex), and Shift (clickable if wired) */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs sm:text-sm font-extrabold">
                <Briefcase className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                <span>{review.userRole || "Trabalhador"}</span>
              </span>

              {onFilterByDepartment ? (
                <button
                  type="button"
                  onClick={() => onFilterByDepartment(deptValue)}
                  title={`Filtrar avaliações do setor ${deptValue}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:border-blue-300 dark:hover:border-blue-700 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
                >
                  <Layers className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                  <span>{deptValue}</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold">
                  <Layers className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                  <span>{deptValue}</span>
                </span>
              )}

              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-extrabold ${
                  review.employeeStatus === "current"
                    ? "bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300"
                    : "bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                }`}
              >
                {review.employeeStatus === "current" ? t("currentEmployee") : t("exEmployee")}
              </span>

              {onFilterByShift ? (
                <button
                  type="button"
                  onClick={() => onFilterByShift(shiftValue)}
                  title={`Filtrar avaliações do turno ${shiftDisplay}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-900 dark:text-indigo-200 text-xs font-bold cursor-pointer transition-colors"
                >
                  <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>{shiftDisplay}</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 text-xs font-bold">
                  <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>{shiftDisplay}</span>
                </span>
              )}
            </div>

            {/* Secondary inline metadata + VIP/Contributor Badge + Period + Edited indicator */}
            <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex-wrap">
              <span className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{review.userDisplayName}</span>
              </span>
              {isVip && (
                <span
                  title="Selo VIP: destaque de conta VIP. Não representa vínculo administrativo nem certificação de veracidade."
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-extrabold whitespace-nowrap shrink-0"
                >
                  <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                  <span>{review.vipLabel || "VIP"}</span>
                </span>
              )}
              {isSimulated && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-[11px] font-extrabold uppercase tracking-wide whitespace-nowrap shrink-0">
                  SIMULADO
                </span>
              )}
              {authorStats?.isTopEvaluator && (
                <span
                  title={`Top Avaliador · Nível ${authorStats.tier} (${authorStats.points} pts · ${authorStats.helpfulVotesReceived} votos úteis)`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-extrabold whitespace-nowrap"
                >
                  <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Top Avaliador</span>
                </span>
              )}
              {authorStats && authorStats.tier !== "Bronze" && (
                <>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    Nível {authorStats.tier}
                  </span>
                </>
              )}
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">{review.contractType || "CLT"}</span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
              <span>{review.workYears}</span>
              {review.employmentPeriod ? (
                <>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span>
                      Admissão: {review.employmentPeriod.admissionLabel} · Desligamento:{" "}
                      {review.employmentPeriod.terminationLabel}
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="capitalize">{formattedDate}</span>
                </>
              )}

              {hasEdits && (
                <>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 text-xs font-extrabold">
                    <Pencil className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                    <span>
                      Avaliação editada{formattedEditedDate ? ` em ${formattedEditedDate}` : ""}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsHistoryOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Ver alterações</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <div
          className={`flex items-center gap-3 px-3.5 py-2 rounded-xl border self-start sm:self-auto shrink-0 ${sentiment.badgeClass}`}
        >
          <span className="font-black text-2xl leading-none tabular-nums">
            {review.generalRating.toFixed(1)}
          </span>
          <div className="space-y-0.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-80 block leading-none">
              {isSimulated ? "Nota ilustrativa — não contabilizada" : "Avaliação geral"}
            </span>
            <StarRating rating={review.generalRating} allowZero size="sm" />
            <span className="text-xs font-bold block leading-none">{sentiment.label}</span>
          </div>
        </div>
      </div>

      {/* Review Headline */}
      <h4 className="font-extrabold text-lg sm:text-xl text-slate-900 dark:text-white leading-snug">
        {renderHighlightedText(review.title, highlightKeyword)}
      </h4>

      {/* Lightweight 6-Dimension Visual Strip (supports highlighting selected dimension focus & unrated pillars) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-5 gap-y-2.5 py-3 border-y border-slate-100 dark:border-slate-800">
        {categories.map((cat) => {
          const isFocus = highlightedDimension === cat.key;
          const isUnrated = unratedSet.has(cat.key);
          return (
            <div
              key={cat.key}
              className={`space-y-1 ${
                isFocus ? "ring-1 ring-blue-400 bg-blue-50/70 dark:bg-blue-950/40 rounded-lg px-2 py-1 -mx-2 -my-1" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-xs">
                <span
                  className={`truncate ${
                    isFocus
                      ? "font-extrabold text-blue-800 dark:text-blue-300"
                      : "font-medium text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {cat.label}
                </span>
                <span
                  className={`tabular-nums shrink-0 ${
                    isUnrated
                      ? "font-semibold text-[11px] text-slate-400 dark:text-slate-500 italic"
                      : "font-extrabold text-slate-900 dark:text-slate-100"
                  }`}
                >
                  {isUnrated ? "Não avaliado" : cat.score.toFixed(1)}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${isUnrated ? "bg-transparent" : getBarColor(cat.score)}`}
                  style={{ width: isUnrated ? "0%" : `${(cat.score / 5) * 100}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Extended Criteria Badges (when provided in 13-criteria evaluation) */}
      {review.extendedRatings && Object.keys(review.extendedRatings).length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
          <span className="font-bold text-slate-500 dark:text-slate-400">Critérios complementares:</span>
          {STANDARD_13_CRITERIA.filter((c) => !c.isCore).map((crit) => {
            const val = review.extendedRatings?.[crit.key as keyof NonNullable<typeof review.extendedRatings>];
            if (typeof val !== "number" || !Number.isFinite(val)) return null;
            return (
              <span
                key={crit.key}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold tabular-nums"
              >
                <span className="text-slate-600 dark:text-slate-300 font-semibold">{crit.shortLabel}:</span>
                <span>{val.toFixed(1)}</span>
              </span>
            );
          })}
        </div>
      )}

      {/* Airy 2-Column Pros & Cons */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-0 md:divide-x md:divide-slate-100 dark:md:divide-slate-800">
        <div className="space-y-1.5 md:pr-6">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-400 font-bold text-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{t("prosLabel")}</span>
          </div>
          <p
            className={`text-[15px] leading-relaxed ${
              isProsOptOut ? "text-slate-500 dark:text-slate-400 italic" : "text-slate-700 dark:text-slate-300"
            }`}
          >
            {isProsOptOut
              ? "Prefiro não opinar"
              : renderHighlightedText(review.pros, highlightKeyword)}
          </p>
        </div>

        <div className="space-y-1.5 md:pl-6">
          <div className="flex items-center gap-2 text-rose-800 dark:text-rose-400 font-bold text-sm">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{t("consLabel")}</span>
          </div>
          <p
            className={`text-[15px] leading-relaxed ${
              isConsOptOut ? "text-slate-500 dark:text-slate-400 italic" : "text-slate-700 dark:text-slate-300"
            }`}
          >
            {isConsOptOut
              ? "Prefiro não opinar"
              : renderHighlightedText(review.cons, highlightKeyword)}
          </p>
        </div>
      </div>

      {/* Optional Free-Form Comment */}
      {review.freeComment && review.freeComment.trim().length > 0 && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-600 dark:text-slate-400">
            <PenLine className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Relato da experiência</span>
          </div>
          <p className="text-slate-700 dark:text-slate-300 text-[15px] leading-relaxed whitespace-pre-line">
            {renderHighlightedText(review.freeComment, highlightKeyword)}
          </p>
        </div>
      )}

      {/* Historical Reported Compensation & Deductions (with explicit disclaimer) */}
      {review.reportedCompensation && (
        <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
              <Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
              <span>Remuneração e condições relatadas no período</span>
            </div>
            {review.reportedCompensation.periodLabel && (
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {review.reportedCompensation.periodLabel}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            {review.reportedCompensation.hourlyRateLabel && (
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <span className="text-slate-500 dark:text-slate-400 font-semibold block">Salário-base</span>
                <span className="font-extrabold text-slate-900 dark:text-slate-100 text-sm tabular-nums">
                  {review.reportedCompensation.hourlyRateLabel}
                </span>
              </div>
            )}
            {review.reportedCompensation.monthlyApproxLabel && (
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <span className="text-slate-500 dark:text-slate-400 font-semibold block">
                  Remuneração mensal aprox.
                </span>
                <span className="font-extrabold text-slate-900 dark:text-slate-100 text-sm tabular-nums">
                  {review.reportedCompensation.monthlyApproxLabel}
                </span>
              </div>
            )}
            {review.reportedCompensation.attendanceBonusLabel && (
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <span className="text-slate-500 dark:text-slate-400 font-semibold block">
                  Adicional condicional
                </span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {review.reportedCompensation.attendanceBonusLabel}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {review.reportedCompensation.deductions && review.reportedCompensation.deductions.length > 0 && (
              <div className="space-y-1">
                <span className="font-extrabold text-slate-700 dark:text-slate-200 block">
                  Descontos em folha relatados
                </span>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {review.reportedCompensation.deductions.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {review.reportedCompensation.optionalBenefits &&
              review.reportedCompensation.optionalBenefits.length > 0 && (
                <div className="space-y-1">
                  <span className="font-extrabold text-slate-700 dark:text-slate-200 block">
                    Adesão opcional relatada
                  </span>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {review.reportedCompensation.optionalBenefits.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
          </div>

          {review.reportedCompensation.disclaimer && (
            <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700 flex items-start gap-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
              <Info className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{review.reportedCompensation.disclaimer}</span>
            </div>
          )}
        </div>
      )}

      {/* Collapsed Discussion Preview Strip */}
      {!repliesOpen && latestReply && (
        <div className="p-3.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 flex items-center justify-between gap-3 flex-wrap">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-900 dark:text-indigo-300 flex-wrap">
              <MessageSquare className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Discussão nos comentários ({visibleReplies.length})</span>
              <span className="text-indigo-300 dark:text-indigo-700" aria-hidden="true">·</span>
              <span className="font-bold text-slate-700 dark:text-slate-300 truncate">
                Último comentário de {latestReply.userDisplayName}
                {latestReply.userRole ? ` (${latestReply.userRole})` : ""}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 line-clamp-1">
              {latestReply.content}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRepliesOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-indigo-100/70 dark:hover:bg-indigo-900/50 border border-indigo-200 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200 text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
          >
            Ver discussão
          </button>
        </div>
      )}

      {/* Interactive Footer (NO Share button) */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap text-sm">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-slate-500 dark:text-slate-400 font-medium hidden sm:inline">{t("wasHelpful")}</span>

          <button
            type="button"
            onClick={() => {
              if (!isSimulated) handleVote(true);
            }}
            disabled={isSimulated || voted !== null || voting}
            title={isSimulated ? "Votação desabilitada para conteúdo demonstrativo simulado" : undefined}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              isSimulated
                ? "opacity-50 cursor-not-allowed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-400"
                : voted === "helpful"
                ? "bg-blue-600 text-white border-blue-600 cursor-pointer"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 cursor-pointer"
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            <span>{t("helpful")} ({review.helpfulCount})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isSimulated) handleVote(false);
            }}
            disabled={isSimulated || voted !== null || voting}
            title={isSimulated ? "Votação desabilitada para conteúdo demonstrativo simulado" : undefined}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              isSimulated
                ? "opacity-50 cursor-not-allowed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-400"
                : voted === "unhelpful"
                ? "bg-slate-800 dark:bg-slate-600 text-white border-slate-800 dark:border-slate-600 cursor-pointer"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 cursor-pointer"
            }`}
          >
            <ThumbsDown className="w-3.5 h-3.5" />
            <span>{t("unhelpful")} ({review.unhelpfulCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setRepliesOpen((prev) => !prev)}
            aria-expanded={repliesOpen}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold transition-colors cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
              repliesOpen
                ? "bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600"
                : visibleReplies.length > 0
                  ? "border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50 hover:bg-indigo-100/70 dark:hover:bg-indigo-900/50 text-indigo-900 dark:text-indigo-200"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Responder ({visibleReplies.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {isAuthor && onReviewUpdated && (
            <button
              type="button"
              onClick={() => setIsEditingOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-800 dark:text-blue-300 font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Editar</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenReportModal(review)}
            className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 px-3 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Flag className="w-4 h-4" />
            <span>{t("report")}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Community Replies Thread */}
      {repliesOpen && (
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
          {visibleReplies.length > 0 ? (
            <div className="space-y-3">
              <h5 className="text-xs font-extrabold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Discussão nos comentários ({visibleReplies.length})</span>
              </h5>
              <div className="pl-3 sm:pl-4 space-y-2.5 border-l border-slate-200 dark:border-slate-700">
                {visibleReplies.map((rpl) => {
                  const canDelete =
                    currentUser &&
                    (currentUser.id === rpl.authorUid || currentUser.role === "admin");
                  const replyStats = getReplyStats ? getReplyStats(rpl) : null;
                  return (
                    <div
                      key={rpl.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap text-xs">
                          <span className="font-bold text-blue-700 dark:text-blue-400 inline-flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>{rpl.userDisplayName}</span>
                          </span>
                          {replyStats?.isTopEvaluator && (
                            <span
                              title={`Top Avaliador · Nível ${replyStats.tier} (${replyStats.points} pts)`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-extrabold whitespace-nowrap"
                            >
                              <Award className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                              <span>Top Avaliador</span>
                            </span>
                          )}
                          {rpl.userRole && (
                            <>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {rpl.userRole}
                              </span>
                            </>
                          )}
                          {rpl.employeeStatus && (
                            <>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                              <span
                                className={`font-bold ${
                                  rpl.employeeStatus === "current"
                                    ? "text-blue-700 dark:text-blue-400"
                                    : "text-slate-600 dark:text-slate-400"
                                }`}
                              >
                                {rpl.employeeStatus === "current" ? "Atual" : "Ex-funcionário"}
                              </span>
                            </>
                          )}
                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                          <span className="text-slate-400 dark:text-slate-500">
                            {new Date(rpl.createdAt).toLocaleDateString(locale, {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleQuoteReply(rpl)}
                            className="text-xs font-bold text-indigo-700 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 cursor-pointer whitespace-nowrap"
                          >
                            Responder comentário
                          </button>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteReply(rpl.id)}
                              disabled={deletingReplyId === rpl.id}
                              className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Excluir</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                        {rpl.content}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Nenhuma resposta ainda. Se você também trabalhou ou trabalha aqui, compartilhe sua visão.
            </p>
          )}

          {!currentUser ? (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 flex-wrap">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Entre com sua conta verificada para responder mantendo anonimato.
              </span>
              <button
                type="button"
                onClick={openAuthModal}
                className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                Entrar para responder
              </button>
            </div>
          ) : currentUser.isSuspended ? (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-800 dark:text-rose-200">
              Sua conta está suspensa pela moderação e não pode enviar respostas.
            </div>
          ) : (
            <form onSubmit={handleSubmitReply} className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  maxLength={120}
                  value={replyRole}
                  onChange={(e) => setReplyRole(e.target.value)}
                  placeholder="Seu cargo (opcional)"
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs font-medium"
                />
                <select
                  aria-label="Vínculo na resposta"
                  value={replyStatus}
                  onChange={(e) => setReplyStatus(e.target.value as any)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-semibold"
                >
                  <option value="">Vínculo (opcional)</option>
                  <option value="current">Trabalhador Atual</option>
                  <option value="former">Ex-trabalhador</option>
                </select>
              </div>
              <textarea
                ref={replyInputRef}
                rows={2}
                maxLength={1200}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Escreva sua resposta respeitosa para complementar ou responder um comentário..."
                className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm resize-none focus:border-blue-500 focus:outline-none"
                required
              />
              {replyError && (
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">{replyError}</p>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Publicado como <strong className="text-slate-700 dark:text-slate-200">{maskRealName(currentUser.realName)}</strong>
                </span>
                <button
                  type="submit"
                  disabled={submittingReply}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submittingReply ? "Enviando..." : "Enviar resposta"}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Edit Review Modal */}
      {isEditingOpen && onReviewUpdated && (
        <EditReviewModal
          review={review}
          onClose={() => setIsEditingOpen(false)}
          onSaved={(updated) => {
            setReview(updated);
            onReviewUpdated(updated);
            setIsEditingOpen(false);
          }}
        />
      )}

      {/* Edit History Modal ("Ver alterações") */}
      {isHistoryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`history-title-${review.id}`}
          onClick={() => setIsHistoryOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden max-h-[85vh] flex flex-col text-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-amber-50/70 dark:bg-amber-950/40">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h3 id={`history-title-${review.id}`} className="font-extrabold text-base text-slate-900 dark:text-white">
                    Histórico de Alterações da Avaliação
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Registro transparente do que foi alterado pelo autor após a publicação inicial.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsHistoryOpen(false)}
                aria-label="Fechar histórico de alterações"
                className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {review.editHistory && review.editHistory.length > 0 ? (
                review.editHistory.map((entry, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-400">
                      <span>Edição #{review.editHistory!.length - idx}</span>
                      <span>
                        {new Date(entry.editedAt).toLocaleString(locale, {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {entry.changes.map((chg, cIdx) => (
                        <div key={cIdx} className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 block">
                            {chg.label}
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200">
                              <span className="font-extrabold block text-[10px] text-rose-700 dark:text-rose-400 mb-1">
                                Antes
                              </span>
                              <p className="leading-relaxed break-words">{chg.before}</p>
                            </div>
                            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200">
                              <span className="font-extrabold block text-[10px] text-emerald-700 dark:text-emerald-400 mb-1">
                                Depois
                              </span>
                              <p className="leading-relaxed break-words">{chg.after}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300">
                  Esta avaliação foi editada pelo autor{formattedEditedDate ? ` em ${formattedEditedDate}` : ""}.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
};
