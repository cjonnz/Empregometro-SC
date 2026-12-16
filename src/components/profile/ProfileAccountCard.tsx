import React from "react";
import { User, UFState } from "../../types";
import { BRAZIL_STATES } from "../../data/brazilLocations";
import { maskRealName } from "../../lib/security";
import type { ContributorStats } from "../../lib/contributorBadges";
import { Award, Trophy, ShieldCheck, Download } from "lucide-react";

interface ProfileAccountCardProps {
  currentUser: User;
  userStats: ContributorStats;
  avatarFailed: boolean;
  setAvatarFailed: (failed: boolean) => void;
  isEditingProfile: boolean;
  setIsEditingProfile: (editing: boolean) => void;
  editName: string;
  setEditName: (v: string) => void;
  editJobTitle: string;
  setEditJobTitle: (v: string) => void;
  editState: UFState | "";
  setEditState: (v: UFState | "") => void;
  editCity: string;
  setEditCity: (v: string) => void;
  citiesForUf: string[];
  isSavingProfile: boolean;
  onSaveProfile: (e: React.FormEvent) => void;
  onExportData: () => void;
}

export const ProfileAccountCard: React.FC<ProfileAccountCardProps> = ({
  currentUser,
  userStats,
  avatarFailed,
  setAvatarFailed,
  isEditingProfile,
  setIsEditingProfile,
  editName,
  setEditName,
  editJobTitle,
  setEditJobTitle,
  editState,
  setEditState,
  editCity,
  setEditCity,
  citiesForUf,
  isSavingProfile,
  onSaveProfile,
  onExportData,
}) => {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-xs">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          {currentUser.avatarUrl && !avatarFailed ? (
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.realName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black text-2xl shrink-0">
              {currentUser.realName ? currentUser.realName.charAt(0).toUpperCase() : "T"}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
                {currentUser.realName}
              </h1>
              <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800 inline-flex items-center gap-1.5 tabular-nums">
                <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                Nível {userStats.tier} ({userStats.points} pts)
              </span>
              {userStats.isTopEvaluator && (
                <span className="px-2.5 py-1 rounded-md text-xs font-extrabold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 inline-flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Top Avaliador</span>
                </span>
              )}
            </div>
            <p className="text-sm sm:text-base font-medium text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-2">
              <span>{currentUser.internalEmail}</span>
              {currentUser.jobTitle && (
                <>
                  <span>•</span>
                  <span>{currentUser.jobTitle}</span>
                </>
              )}
              {(currentUser.locationCity || currentUser.locationState) && (
                <>
                  <span>•</span>
                  <span>
                    {currentUser.locationCity || "Brasil"}
                    {currentUser.locationState ? `, ${currentUser.locationState}` : ""}
                  </span>
                </>
              )}
            </p>
            <p className="text-sm text-slate-700 dark:text-slate-200 font-semibold flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Identidade pública anonimizada:</span>
              <span className="font-mono text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                {maskRealName(currentUser.realName)}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <button
            type="button"
            onClick={() => setIsEditingProfile(!isEditingProfile)}
            className="flex-1 md:flex-none px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold text-sm transition-colors cursor-pointer"
          >
            {isEditingProfile ? "Cancelar Edição" : "Editar Dados"}
          </button>
          <button
            type="button"
            onClick={onExportData}
            className="flex-1 md:flex-none px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exportar JSON (LGPD)</span>
          </button>
        </div>
      </div>

      {isEditingProfile && (
        <form
          onSubmit={onSaveProfile}
          className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4"
        >
          <div>
            <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
              Nome Completo
            </label>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl font-medium text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
              Cargo / Área
            </label>
            <input
              type="text"
              value={editJobTitle}
              onChange={(e) => setEditJobTitle(e.target.value)}
              placeholder="Ex: Analista Administrativo"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl font-medium text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
              Estado (UF)
            </label>
            <select
              value={editState}
              onChange={(e) => {
                setEditState(e.target.value as UFState | "");
                setEditCity("");
              }}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">Selecione...</option>
              {BRAZIL_STATES.map((st) => (
                <option key={st.uf} value={st.uf}>
                  {st.uf} — {st.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
              Cidade
            </label>
            <input
              list="profile-cities-list"
              type="text"
              value={editCity}
              onChange={(e) => setEditCity(e.target.value)}
              placeholder="Selecione ou digite..."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl font-medium text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <datalist id="profile-cities-list">
              {citiesForUf.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={isSavingProfile}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSavingProfile ? "Salvando..." : "Salvar Alterações"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
