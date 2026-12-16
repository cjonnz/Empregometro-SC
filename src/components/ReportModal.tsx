import React, { useState, useEffect } from "react";
import { Review } from "../types";
import { useAuth } from "../context/AuthContext";
import { createReportInFirestore } from "../lib/firebase";
import { X, Flag, AlertTriangle } from "lucide-react";

interface ReportModalProps {
  review: Review | null;
  onClose: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({ review, onClose }) => {
  const { currentUser, openAuthModal, showToast } = useAuth();
  const [reason, setReason] = useState<
    "Xingamentos/Ofensa" | "Nome de funcionário citado" | "Conteúdo Falso" | "Spam" | "Outro"
  >("Xingamentos/Ofensa");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!review) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [review, onClose]);

  if (!review) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      showToast("Entre com sua conta para registrar uma denúncia fundamentada.", "info");
      openAuthModal();
      return;
    }
    if (currentUser.isSuspended) {
      showToast("Sua conta está suspensa pela moderação e não pode enviar denúncias.", "error");
      return;
    }
    if (description.trim().length < 10) {
      showToast("Descreva o motivo com pelo menos 10 caracteres.", "error");
      return;
    }

    setSubmitting(true);
    try {
      await createReportInFirestore({
        reviewId: review.id,
        reviewTitle: review.title,
        companyName: review.companyName,
        reporterUserId: currentUser.id,
        reason,
        description: description.trim(),
      });
      showToast("Denúncia registrada e encaminhada à equipe de moderação.", "info");
      setDescription("");
      onClose();
    } catch {
      showToast("Não foi possível enviar a denúncia neste momento.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-6 space-y-5 text-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div id="report-modal-title" className="flex items-center gap-2 text-rose-700 dark:text-rose-400 font-extrabold text-base">
            <Flag className="w-5 h-5" />
            <span>Denunciar Avaliação</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de denúncia"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm space-y-1">
          <p className="font-bold text-slate-800 dark:text-slate-100">Avaliação apontada:</p>
          <p className="text-slate-600 dark:text-slate-300">
            "{review.title}" · {review.companyName}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="report-reason" className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
              Motivo da denúncia *
            </label>
            <select
              id="report-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value as any)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 font-medium"
            >
              <option value="Xingamentos/Ofensa">Xingamentos ou ofensa pessoal</option>
              <option value="Nome de funcionário citado">Identificação nominal de pessoa física</option>
              <option value="Conteúdo Falso">Informação falsa ou difamação</option>
              <option value="Spam">Spam ou autopromoção comercial</option>
              <option value="Outro">Outro motivo</option>
            </select>
          </div>

          <div>
            <label htmlFor="report-description" className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
              Detalhamento para a moderação *
            </label>
            <textarea
              id="report-description"
              rows={3}
              minLength={10}
              placeholder="Explique objetivamente qual regra do Código de Conduta foi violada..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 resize-none"
              required
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>{submitting ? "Enviando..." : "Enviar Denúncia"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
