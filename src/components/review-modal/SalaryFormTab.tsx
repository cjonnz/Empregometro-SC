import React from "react";
import { SeniorityLevel, ContractType, WorkModelType } from "../../types";
import { CONTRACT_TYPES } from "../../data/brazilLocations";
import { Banknote, Check, AlertTriangle } from "lucide-react";

const COMMON_BENEFITS = [
  "Vale Refeição (VR)",
  "Vale Alimentação (VA)",
  "Plano de Saúde",
  "Plano Odontológico",
  "Auxílio Academia",
  "Participação nos Lucros (PLR)",
  "Auxílio Home Office",
  "Auxílio Creche",
  "Seguro de Vida",
  "Auxílio Educação",
];

interface SalaryFormTabProps {
  salRole: string;
  setSalRole: (v: string) => void;
  salSeniority: SeniorityLevel;
  setSalSeniority: (v: SeniorityLevel) => void;
  salContract: ContractType;
  setSalContract: (v: ContractType) => void;
  salMonthly: number;
  setSalMonthly: (v: number) => void;
  salYearlyBonus: number;
  setSalYearlyBonus: (v: number) => void;
  salWorkModel: WorkModelType;
  setSalWorkModel: (v: WorkModelType) => void;
  selectedBenefits: string[];
  toggleBenefit: (benefit: string) => void;
  modError: string;
  isSubmitting: boolean;
  isAdmin: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export const SalaryFormTab: React.FC<SalaryFormTabProps> = ({
  salRole,
  setSalRole,
  salSeniority,
  setSalSeniority,
  salContract,
  setSalContract,
  salMonthly,
  setSalMonthly,
  salYearlyBonus,
  setSalYearlyBonus,
  salWorkModel,
  setSalWorkModel,
  selectedBenefits,
  toggleBenefit,
  modError,
  isSubmitting,
  isAdmin,
  onSubmit,
  onCancel,
}) => {
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">Cargo *</label>
          <input
            type="text"
            placeholder="Ex: Técnico de Enfermagem, Desenvolvedor..."
            value={salRole}
            onChange={(e) => setSalRole(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">Senioridade</label>
          <select
            value={salSeniority}
            onChange={(e) => setSalSeniority(e.target.value as SeniorityLevel)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
          >
            <option value="Estágio">Estágio</option>
            <option value="Júnior">Júnior</option>
            <option value="Pleno">Pleno</option>
            <option value="Sênior">Sênior</option>
            <option value="Especialista / Lead">Especialista / Lead</option>
            <option value="Gerência / Coordenação">Gerência / Coordenação</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Regime</label>
          <select
            value={salContract}
            onChange={(e) => setSalContract(e.target.value as ContractType)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
          >
            {CONTRACT_TYPES.map((ct) => (
              <option key={ct.value} value={ct.value}>
                {ct.value}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            Salário Mensal (R$) *
          </label>
          <input
            type="number"
            min="300"
            step="50"
            value={salMonthly}
            onChange={(e) => setSalMonthly(Number(e.target.value))}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-bold tabular-nums"
            required
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">PLR / Bônus Anual</label>
          <input
            type="number"
            min="0"
            step="100"
            value={salYearlyBonus}
            onChange={(e) => setSalYearlyBonus(Number(e.target.value))}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm tabular-nums"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">Modelo</label>
        <div className="grid grid-cols-3 gap-2.5">
          {(["100% Remoto", "Híbrido", "Presencial"] as WorkModelType[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setSalWorkModel(mode)}
              className={`py-2.5 rounded-xl text-sm font-semibold border cursor-pointer ${
                salWorkModel === mode
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <label className="block text-sm font-bold text-slate-800 dark:text-slate-200">Benefícios recebidos</label>
        <div className="flex flex-wrap gap-2">
          {COMMON_BENEFITS.map((benefit) => {
            const isSelected = selectedBenefits.includes(benefit);
            return (
              <button
                key={benefit}
                type="button"
                onClick={() => toggleBenefit(benefit)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                  isSelected
                    ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />}
                <span>{benefit}</span>
              </button>
            );
          })}
        </div>
      </div>

      {modError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm font-semibold flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <span>{modError}</span>
        </div>
      )}

      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
        >
          <Banknote className="w-4 h-4" />
          <span>
            {isSubmitting
              ? "Verificando e enviando..."
              : isAdmin
              ? "Publicar Salário"
              : "Enviar Salário para Moderação"}
          </span>
        </button>
      </div>
    </form>
  );
};
