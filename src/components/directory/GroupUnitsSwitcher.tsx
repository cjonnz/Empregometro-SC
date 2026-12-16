import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  MapPin,
  Search,
  ChevronRight,
  Building2,
  X,
  Layers,
} from "lucide-react";
import type { Brand, BusinessGroup, Establishment, UFState } from "../../types";
import {
  getOperationalStatusLabel,
  getRelationshipTypeLabel,
} from "../../data/economicTaxonomy";
import {
  getEstablishmentCategoryMeta,
  groupUnitsByStateAndCity,
} from "../../lib/directorySearch";
import { normalizeLocationName } from "../../lib/companyMetrics";

interface GroupUnitsSwitcherProps {
  group: BusinessGroup;
  establishments: Establishment[];
  brands: Brand[];
  currentEstablishmentId: string;
}

export const GroupUnitsSwitcher: React.FC<GroupUnitsSwitcherProps> = ({
  group,
  establishments,
  brands,
  currentEstablishmentId,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<UFState | "">("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [brandFilter, setBrandFilter] = useState<string>("");
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const otherUnitsCount = Math.max(0, establishments.length - 1);

  const statesOptions = useMemo(
    () =>
      Array.from(new Set(establishments.map((e) => e.state))).sort((a, b) =>
        a.localeCompare(b, "pt-BR")
      ),
    [establishments]
  );

  const filteredEstablishments = useMemo(() => {
    const q = normalizeLocationName(searchQuery);
    return establishments.filter((est) => {
      if (stateFilter && est.state !== stateFilter) return false;
      if (categoryFilter && est.categoryGroup !== categoryFilter) return false;
      if (brandFilter && !est.brandIds.includes(brandFilter)) return false;
      if (q) {
        const blob = normalizeLocationName(
          `${est.unitName} ${est.city} ${est.state} ${est.establishmentType}`
        );
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [establishments, searchQuery, stateFilter, categoryFilter, brandFilter]);

  const stateTree = useMemo(
    () => groupUnitsByStateAndCity(filteredEstablishments),
    [filteredEstablishments]
  );

  const switcherContent = (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar cidade ou unidade..."
            aria-label="Filtrar outras unidades do grupo"
            className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value as UFState | "")}
            aria-label="Filtrar unidades por estado"
            className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <option value="">Todos os UFs</option>
            {statesOptions.map((uf) => (
              <option key={uf} value={uf}>
                {uf}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filtrar unidades por categoria"
            className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <option value="">Todos os tipos</option>
            <option value="industrial">Fábricas / Produção</option>
            <option value="comercial">Lojas / Varejo</option>
            <option value="logistica">Logística / CD</option>
            <option value="administrativo">Administrativo</option>
            <option value="tecnologia_pesquisa">Técnico / P&amp;D</option>
          </select>
        </div>

        {brands.length > 0 && (
          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            aria-label="Filtrar unidades por marca"
            className="w-full h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <option value="">Todas as marcas do grupo</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {stateTree.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
          Nenhuma unidade corresponde aos filtros aplicados.
        </p>
      ) : (
        <div className="space-y-3 max-h-[54vh] overflow-y-auto pr-1">
          {stateTree.map((st) => (
            <div key={st.state} className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                <span>
                  {st.stateName} ({st.state})
                </span>
                <span className="tabular-nums">{st.unitsCount}</span>
              </div>

              <div className="space-y-1.5">
                {st.cities.map((cityGroup) => (
                  <div key={`${st.state}-${cityGroup.city}`} className="space-y-1">
                    <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300 px-1 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{cityGroup.city}</span>
                    </p>
                    <ul className="space-y-1">
                      {cityGroup.units.map((unit) => {
                        const isCurrent = unit.id === currentEstablishmentId;
                        const catMeta = getEstablishmentCategoryMeta(unit.categoryGroup);
                        const isHistoricalOrPending =
                          unit.operationalStatus !== "ativo" ||
                          unit.verificationStatus === "informacao_historica";

                        return (
                          <li key={unit.id}>
                            <Link
                              to={`/unidade/${unit.slug || unit.id}`}
                              onClick={() => setMobileSheetOpen(false)}
                              className={`block p-2.5 rounded-xl border text-left transition-colors ${
                                isCurrent
                                  ? "border-blue-500 bg-blue-50/90 dark:bg-blue-950/50"
                                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                                  {unit.unitName}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${catMeta.badgeClass}`}
                                >
                                  {catMeta.shortLabel}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                <span>{unit.establishmentType}</span>
                                <span>·</span>
                                <span>{getRelationshipTypeLabel(unit.relationshipType)}</span>
                                {isHistoricalOrPending && (
                                  <>
                                    <span>·</span>
                                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                      {getOperationalStatusLabel(unit.operationalStatus)}
                                    </span>
                                  </>
                                )}
                                {isCurrent && (
                                  <>
                                    <span>·</span>
                                    <span className="text-blue-700 dark:text-blue-300 font-bold">
                                      Unidade atual
                                    </span>
                                  </>
                                )}
                              </div>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
        <Link
          to={`/grupo/${group.slug}`}
          onClick={() => setMobileSheetOpen(false)}
          className="w-full py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between transition-colors"
        >
          <span>Ver perfil completo de {group.tradeName}</span>
          <ChevronRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Panel (§9) */}
      <aside
        aria-label="Outras unidades deste grupo"
        className="hidden lg:block sticky top-32 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Outras unidades deste grupo</span>
            </h2>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
              {establishments.length}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Navegação direta em {group.tradeName} por estado e município
          </p>
        </div>

        {switcherContent}
      </aside>

      {/* Mobile Compact Sticky Bar (< 15% height) + Expandable Drawer (§9) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 py-2">
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="w-full px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-bold flex items-center justify-between gap-2 cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Layers className="w-4 h-4 shrink-0" />
            <span className="truncate">
              Outras unidades deste grupo ({otherUnitsCount > 0 ? `${establishments.length} unid.` : "1 unid."})
            </span>
          </span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </button>
      </div>

      {mobileSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/60 flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Outras unidades deste grupo"
        >
          <div className="w-full max-h-[82vh] rounded-t-2xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-4 space-y-3 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-slate-50">
                  Outras unidades deste grupo
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {group.tradeName} — selecione uma unidade para abrir
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Fechar lista de unidades"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {switcherContent}
          </div>
        </div>
      )}
    </>
  );
};
