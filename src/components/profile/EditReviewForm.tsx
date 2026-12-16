import React from "react";
import { Review, WorkShiftType } from "../../types";
import { CONTRACT_TYPES, WORK_SHIFTS, WORK_DEPARTMENTS } from "../../data/brazilLocations";
import { WORK_PILLARS } from "../../lib/companyMetrics";
import { StarRating } from "../StarRating";

interface EditReviewFormProps {
  review: Review;
  revEditRole: string;
  setRevEditRole: (v: string) => void;
  revEditDepartment: string;
  setRevEditDepartment: (v: string) => void;
  revEditStatus: "current" | "former";
  setRevEditStatus: (v: "current" | "former") => void;
  revEditShift: WorkShiftType | "";
  setRevEditShift: (v: WorkShiftType | "") => void;
  revEditContract: Review["contractType"];
  setRevEditContract: (v: Review["contractType"]) => void;
  revEditTitle: string;
  setRevEditTitle: (v: string) => void;
  revEditGeneralRating: number;
  setRevEditGeneralRating: (v: number) => void;
  revEditCategories: Review["categoryRatings"];
  setRevEditCategories: React.Dispatch<React.SetStateAction<Review["categoryRatings"]>>;
  revEditPros: string;
  setRevEditPros: (v: string) => void;
  revEditCons: string;
  setRevEditCons: (v: string) => void;
  revEditProsOptOut: boolean;
  setRevEditProsOptOut: (v: boolean) => void;
  revEditConsOptOut: boolean;
  setRevEditConsOptOut: (v: boolean) => void;
  revEditFreeComment: string;
  setRevEditFreeComment: (v: string) => void;
  savingReviewEdit: boolean;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const EditReviewForm: React.FC<EditReviewFormProps> = ({
  review,
  revEditRole,
  setRevEditRole,
  revEditDepartment,
  setRevEditDepartment,
  revEditStatus,
  setRevEditStatus,
  revEditShift,
  setRevEditShift,
  revEditContract,
  setRevEditContract,
  revEditTitle,
  setRevEditTitle,
  revEditGeneralRating,
  setRevEditGeneralRating,
  revEditCategories,
  setRevEditCategories,
  revEditPros,
  setRevEditPros,
  revEditCons,
  setRevEditCons,
  revEditProsOptOut,
  setRevEditProsOptOut,
  revEditConsOptOut,
  setRevEditConsOptOut,
  revEditFreeComment,
  setRevEditFreeComment,
  savingReviewEdit,
  onCancel,
  onSubmit,
}) => {
  return (
    <form
      onSubmit={onSubmit}
      className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 space-y-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-black text-lg text-slate-900 dark:text-slate-50">
          Editar Avaliação — {review.companyName}
        </h3>
        <button
          type="button"
          onClick={onCancel}
          className="text-sm font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
        >
          Cancelar
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <input
          type="text"
          aria-label="Cargo"
          value={revEditRole}
          onChange={(e) => setRevEditRole(e.target.value)}
          placeholder="Cargo *"
          className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
          required
        />
        <div>
          <input
            type="text"
            aria-label="Setor / Área"
            list="profile-review-departments"
            value={revEditDepartment}
            onChange={(e) => setRevEditDepartment(e.target.value)}
            placeholder="Setor *"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
            required
          />
          <datalist id="profile-review-departments">
            {WORK_DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept} />
            ))}
          </datalist>
        </div>
        <select
          aria-label="Vínculo"
          value={revEditStatus}
          onChange={(e) => setRevEditStatus(e.target.value as "current" | "former")}
          className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
        >
          <option value="current">Trabalhador Atual</option>
          <option value="former">Ex-trabalhador</option>
        </select>
        <select
          aria-label="Turno"
          value={revEditShift}
          onChange={(e) => setRevEditShift(e.target.value as WorkShiftType | "")}
          className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
          required
        >
          <option value="">Selecione o turno...</option>
          {WORK_SHIFTS.map((sh) => (
            <option key={sh.value} value={sh.value}>
              {sh.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Regime"
          value={revEditContract}
          onChange={(e) => setRevEditContract(e.target.value as Review["contractType"])}
          className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
        >
          {CONTRACT_TYPES.map((ct) => (
            <option key={ct.value} value={ct.value}>
              {ct.value}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
        <input
          type="text"
          value={revEditTitle}
          onChange={(e) => setRevEditTitle(e.target.value)}
          placeholder="Título"
          className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
          required
        />
        <div className="flex items-center justify-between px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Nota Geral:</span>
          <StarRating
            rating={revEditGeneralRating}
            interactive
            allowZero
            showValue
            onChange={setRevEditGeneralRating}
            size="sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {WORK_PILLARS.map((pillar) => (
          <div
            key={pillar.key}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-between"
          >
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{pillar.shortLabel}</span>
            <StarRating
              rating={revEditCategories[pillar.key]}
              interactive
              allowZero
              onChange={(val) =>
                setRevEditCategories((prev) => ({ ...prev, [pillar.key]: val }))
              }
              size="sm"
            />
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        <textarea
          rows={3}
          disabled={revEditProsOptOut}
          maxLength={2500}
          value={revEditProsOptOut ? "" : revEditPros}
          onChange={(e) => setRevEditPros(e.target.value)}
          placeholder={
            revEditProsOptOut
              ? "Marcado como: Prefiro não opinar"
              : "Pontos positivos (mín. 25 caracteres)..."
          }
          className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:bg-slate-100 dark:disabled:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm"
          required={!revEditProsOptOut}
        />
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={revEditProsOptOut}
            onChange={(e) => setRevEditProsOptOut(e.target.checked)}
          />
          <span>Não há pontos positivos / Prefiro não opinar</span>
        </label>
      </div>

      <div className="space-y-1.5">
        <textarea
          rows={3}
          disabled={revEditConsOptOut}
          maxLength={2500}
          value={revEditConsOptOut ? "" : revEditCons}
          onChange={(e) => setRevEditCons(e.target.value)}
          placeholder={
            revEditConsOptOut
              ? "Marcado como: Prefiro não opinar"
              : "Pontos negativos (mín. 25 caracteres)..."
          }
          className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:bg-slate-100 dark:disabled:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm"
          required={!revEditConsOptOut}
        />
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={revEditConsOptOut}
            onChange={(e) => setRevEditConsOptOut(e.target.checked)}
          />
          <span>Não há pontos negativos / Prefiro não opinar</span>
        </label>
      </div>

      <textarea
        rows={2}
        maxLength={2500}
        value={revEditFreeComment}
        onChange={(e) => setRevEditFreeComment(e.target.value)}
        placeholder="Comentário livre opcional..."
        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
      />

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Suas alterações ficam registradas no botão &ldquo;Ver alterações&rdquo;.
        </span>
        <button
          type="submit"
          disabled={savingReviewEdit}
          className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
        >
          {savingReviewEdit ? "Salvando..." : "Salvar Edição"}
        </button>
      </div>
    </form>
  );
};
