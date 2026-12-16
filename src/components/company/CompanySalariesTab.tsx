import React, { useState, useMemo, useEffect } from "react";
import { Company, SalaryReport } from "../../types";
import { EmptyState } from "../EmptyState";
import { Banknote, PlusCircle, Search, ThumbsUp, ChevronDown, ExternalLink, Gift } from "lucide-react";
import { getResearchedSalarySpan, safeExternalUrl } from "../../lib/companyMetrics";

interface CompanySalariesTabProps {
  company: Company;
  publicSalaries: SalaryReport[];
  allSalaries: SalaryReport[];
  comparableCompanies: Company[];
  votedIds: Set<string>;
  onOpenNewSalary: () => void;
  onVoteSalary: (salaryId: string) => void;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }
  return sorted[mid];
}

function normalizeSearch(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export const CompanySalariesTab: React.FC<CompanySalariesTabProps> = ({
  company,
  publicSalaries,
  allSalaries,
  comparableCompanies,
  votedIds,
  onOpenNewSalary,
  onVoteSalary,
}) => {
  const [salaryQuery, setSalaryQuery] = useState("");
  const [salarySeniority, setSalarySeniority] = useState("");
  const [salaryContract, setSalaryContract] = useState("");
  const [salaryWorkModel, setSalaryWorkModel] = useState("");
  const [compareSalaryCompanyId, setCompareSalaryCompanyId] = useState("");
  const [visibleSalaries, setVisibleSalaries] = useState(10);

  useEffect(() => {
    setSalaryQuery("");
    setSalarySeniority("");
    setSalaryContract("");
    setSalaryWorkModel("");
    setCompareSalaryCompanyId("");
  }, [company.id]);

  useEffect(() => {
    setVisibleSalaries(10);
  }, [company.id, salaryQuery, salarySeniority, salaryContract, salaryWorkModel]);

  const filteredSalaries = useMemo(() => {
    const q = normalizeSearch(salaryQuery.trim());
    return publicSalaries.filter((s) => {
      if (q && !normalizeSearch(s.role).includes(q)) return false;
      if (salarySeniority && s.seniority !== salarySeniority) return false;
      if (salaryContract && s.contractType !== salaryContract) return false;
      if (salaryWorkModel && s.workModel !== salaryWorkModel) return false;
      return true;
    });
  }, [publicSalaries, salaryQuery, salarySeniority, salaryContract, salaryWorkModel]);

  const researchedSalaries = company.researchedSalaries || [];
  const filteredResearchedSalaries = useMemo(() => {
    const q = normalizeSearch(salaryQuery.trim());
    if (!q) return researchedSalaries;
    return researchedSalaries.filter(
      (item) =>
        normalizeSearch(item.role).includes(q) ||
        normalizeSearch(item.level || "").includes(q) ||
        normalizeSearch(item.sourceName).includes(q)
    );
  }, [researchedSalaries, salaryQuery]);

  const researchedSpan = useMemo(() => getResearchedSalarySpan(company), [company]);

  const salaryStats = useMemo(() => {
    if (filteredSalaries.length === 0) {
      return { min: 0, median: 0, avg: 0, max: 0, avgBonusMonthly: 0, bonusSharePct: 0 };
    }
    const baseValues = filteredSalaries.map((s) => s.monthlySalary);
    const total = baseValues.reduce((sum, v) => sum + v, 0);
    const min = Math.min(...baseValues);
    const max = Math.max(...baseValues);
    const avg = Math.round(total / filteredSalaries.length);
    const median = computeMedian(baseValues);
    const avgBonusYearly =
      filteredSalaries.reduce((sum, s) => sum + (s.yearlyBonus || 0), 0) / filteredSalaries.length;
    const avgBonusMonthly = Math.round(avgBonusYearly / 12);
    const totalComp = avg + avgBonusMonthly;
    const bonusSharePct = totalComp > 0 ? Math.round((avgBonusMonthly / totalComp) * 100) : 0;
    return { min, median, avg, max, avgBonusMonthly, bonusSharePct };
  }, [filteredSalaries]);

  const salaryComparisonCandidates = useMemo(() => {
    const companyIdsWithSals = new Set(
      allSalaries
        .filter((s) => s.companyId !== company.id && (!s.status || s.status === "approved"))
        .map((s) => s.companyId)
    );
    return comparableCompanies.filter((c) => companyIdsWithSals.has(c.id));
  }, [allSalaries, comparableCompanies, company.id]);

  const salaryComparatorStats = useMemo(() => {
    if (!compareSalaryCompanyId) return null;
    const targetComp = comparableCompanies.find((c) => c.id === compareSalaryCompanyId);
    const compSals = allSalaries.filter(
      (s) => s.companyId === compareSalaryCompanyId && (!s.status || s.status === "approved")
    );
    if (!targetComp || compSals.length === 0) return null;
    const avg = Math.round(compSals.reduce((sum, s) => sum + s.monthlySalary, 0) / compSals.length);
    const median = computeMedian(compSals.map((s) => s.monthlySalary));
    return { company: targetComp, avg, median, count: compSals.length };
  }, [compareSalaryCompanyId, comparableCompanies, allSalaries]);

  const hasAnySalaryData = publicSalaries.length > 0 || researchedSalaries.length > 0;
  const formalBenefits = company.formalBenefits || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-50">
            Remunerações &amp; Benefícios em {company.name}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Faixas salariais (mínimo, mediana e máximo), referências públicas pesquisadas e benefícios confirmados.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewSalary}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center gap-2 self-start sm:self-auto shrink-0 whitespace-nowrap cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Informar Salário</span>
        </button>
      </div>

      {hasAnySalaryData && (
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={salaryQuery}
              onChange={(e) => setSalaryQuery(e.target.value)}
              placeholder="Filtrar cargo..."
              aria-label="Filtrar salários por cargo"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs sm:text-sm font-medium"
            />
          </div>
          {publicSalaries.length > 0 && (
            <>
              <select
                aria-label="Filtrar salários por senioridade"
                value={salarySeniority}
                onChange={(e) => setSalarySeniority(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <option value="">Senioridade: Todas</option>
                {Array.from(new Set(publicSalaries.map((s) => s.seniority))).map((sen) => (
                  <option key={sen} value={sen}>
                    {sen}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filtrar salários por regime"
                value={salaryContract}
                onChange={(e) => setSalaryContract(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <option value="">Regime: Todos</option>
                {Array.from(new Set(publicSalaries.map((s) => s.contractType))).map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filtrar salários por modelo"
                value={salaryWorkModel}
                onChange={(e) => setSalaryWorkModel(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <option value="">Modelo: Todos</option>
                {Array.from(new Set(publicSalaries.map((s) => s.workModel))).map((wm) => (
                  <option key={wm} value={wm}>
                    {wm}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      )}

      {publicSalaries.length > 0 && filteredSalaries.length > 0 && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Mínimo Reportado</span>
              <span className="text-xl font-black text-slate-900 dark:text-slate-50">
                R$ {salaryStats.min.toLocaleString("pt-BR")}
              </span>
            </div>
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Mediana Salarial</span>
              <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400">
                R$ {salaryStats.median.toLocaleString("pt-BR")}
              </span>
            </div>
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Média Mensal</span>
              <span className="text-xl font-black text-slate-900 dark:text-slate-50">
                R$ {salaryStats.avg.toLocaleString("pt-BR")}
              </span>
            </div>
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Maior Registrado</span>
              <span className="text-xl font-black text-slate-900 dark:text-slate-50">
                R$ {salaryStats.max.toLocaleString("pt-BR")}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
              <span>Amplitude salarial ({filteredSalaries.length} registros)</span>
              <span>
                Base fixa ({100 - salaryStats.bonusSharePct}%) · PLR/Bônus mensalizado (
                {salaryStats.bonusSharePct}%)
              </span>
            </div>
            <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              <div
                className="h-full bg-emerald-600"
                style={{ width: `${100 - salaryStats.bonusSharePct}%` }}
              />
              {salaryStats.bonusSharePct > 0 && (
                <div
                  className="h-full bg-blue-500"
                  style={{ width: `${salaryStats.bonusSharePct}%` }}
                />
              )}
            </div>
          </div>

          {salaryComparisonCandidates.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <select
                aria-label="Comparar média salarial com outra empresa"
                value={compareSalaryCompanyId}
                onChange={(e) => setCompareSalaryCompanyId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <option value="">Comparar salários com outra empresa...</option>
                {salaryComparisonCandidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.cityName} - {c.state})
                  </option>
                ))}
              </select>

              {salaryComparatorStats && (
                <div className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 tabular-nums flex flex-wrap items-center gap-3">
                  <span>
                    {salaryComparatorStats.company.name}: mediana{" "}
                    <strong className="text-indigo-700 dark:text-indigo-400">
                      R$ {salaryComparatorStats.median.toLocaleString("pt-BR")}
                    </strong>{" "}
                    ({salaryComparatorStats.count} reg.)
                  </span>
                  <span
                    className={
                      salaryStats.median >= salaryComparatorStats.median
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-rose-700 dark:text-rose-400"
                    }
                  >
                    {salaryStats.median >= salaryComparatorStats.median ? "+" : ""}
                    R$ {(salaryStats.median - salaryComparatorStats.median).toLocaleString("pt-BR")} diferença na mediana
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {filteredSalaries.length > 0 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredSalaries.slice(0, visibleSalaries).map((sal) => {
              const monthlyBonus = sal.yearlyBonus ? Math.round(sal.yearlyBonus / 12) : 0;
              const basePct =
                monthlyBonus > 0
                  ? Math.round((sal.monthlySalary / (sal.monthlySalary + monthlyBonus)) * 100)
                  : 100;
              return (
                <div
                  key={sal.id}
                  className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                        {sal.seniority} · {sal.contractType}
                      </span>
                      <h4 className="text-lg font-extrabold text-slate-900 dark:text-slate-50">{sal.role}</h4>
                      <span className="text-sm font-medium text-slate-600 dark:text-slate-300 block">
                        {sal.workModel} · {sal.city} - {sal.state}
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold block">Salário Base</span>
                      <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                        R$ {sal.monthlySalary.toLocaleString("pt-BR")}
                      </span>
                      {sal.yearlyBonus && (
                        <span className="text-xs font-bold text-blue-700 dark:text-blue-400 block tabular-nums">
                          + R$ {sal.yearlyBonus.toLocaleString("pt-BR")} PLR/Bônus
                        </span>
                      )}
                    </div>
                  </div>

                  {monthlyBonus > 0 && (
                    <div className="space-y-1">
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                        <div className="h-full bg-emerald-600" style={{ width: `${basePct}%` }} />
                        <div className="h-full bg-blue-500" style={{ width: `${100 - basePct}%` }} />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums block">
                        Fixo ({basePct}%) + PLR mensalizada (~R$ {monthlyBonus.toLocaleString("pt-BR")}/mês)
                      </span>
                    </div>
                  )}

                  {sal.benefits && sal.benefits.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                      <span className="font-bold text-slate-500 dark:text-slate-400 mr-2">Benefícios:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {sal.benefits.join(" · ")}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-500 dark:text-slate-400">
                    <span>Informado anonimamente</span>
                    <button
                      type="button"
                      onClick={() => onVoteSalary(sal.id)}
                      disabled={votedIds.has(sal.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer tabular-nums disabled:opacity-60 whitespace-nowrap"
                    >
                      <ThumbsUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Útil ({sal.helpfulCount})</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {visibleSalaries < filteredSalaries.length && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleSalaries((prev) => prev + 10)}
                className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>Mostrar mais salários ({filteredSalaries.length - visibleSalaries} restantes)</span>
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Researched Public Salary References */}
      {filteredResearchedSalaries.length > 0 && (
        <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-50">
                Referências Salariais Pesquisadas em Portais Públicos ({filteredResearchedSalaries.length})
              </h4>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Levantamento em InfoJobs, Indeed, Glassdoor, Salário.com.br/CAGED e vagas publicadas na região.
              </p>
            </div>
            {researchedSpan && (
              <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-xl tabular-nums shrink-0 self-start sm:self-auto">
                Faixa geral: R$ {researchedSpan.min.toLocaleString("pt-BR")} – R${" "}
                {researchedSpan.max.toLocaleString("pt-BR")}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredResearchedSalaries.map((item, idx) => {
              const safeUrl = safeExternalUrl(item.sourceUrl || undefined);
              const valueLabel =
                typeof item.salaryMin === "number" &&
                typeof item.salaryMax === "number" &&
                item.salaryMin > 0 &&
                item.salaryMax > 0
                  ? `R$ ${item.salaryMin.toLocaleString("pt-BR")} – R$ ${item.salaryMax.toLocaleString("pt-BR")}`
                  : typeof item.monthlySalary === "number" && item.monthlySalary > 0
                  ? `R$ ${item.monthlySalary.toLocaleString("pt-BR")}`
                  : "A combinar / Não divulgado";

              return (
                <div
                  key={`${item.role}-${idx}`}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      {item.level && (
                        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 block">
                          {item.level}
                        </span>
                      )}
                      <h5 className="text-base font-extrabold text-slate-900 dark:text-slate-50">{item.role}</h5>
                    </div>
                    <span className="text-base font-black text-emerald-700 dark:text-emerald-400 tabular-nums text-right shrink-0">
                      {valueLabel}
                    </span>
                  </div>

                  {item.notes && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.notes}</p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <span>
                      Fonte: <strong className="text-slate-700 dark:text-slate-200">{item.sourceName}</strong>
                      {item.periodLabel ? ` · ${item.periodLabel}` : ""}
                    </span>
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-bold shrink-0"
                      >
                        <span>Ver fonte</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Formal Corporate Benefits Summary */}
      {formalBenefits.length > 0 && (
        <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Gift className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-50">
              Benefícios Corporativos Mapeados ({formalBenefits.length})
            </h4>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {formalBenefits.map((ben, idx) => (
              <div
                key={`${ben.name}-${idx}`}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-slate-900 dark:text-slate-100">{ben.name}</span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                    {ben.category}
                  </span>
                </div>
                {ben.details && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{ben.details}</p>
                )}
                <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">Fonte: {ben.sourceName}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Only show EmptyState if there are no matching community reports AND no researched salary items */}
      {filteredSalaries.length === 0 && filteredResearchedSalaries.length === 0 && (
        <EmptyState
          icon={Banknote}
          title={
            publicSalaries.length === 0 && researchedSalaries.length === 0
              ? `Nenhum salário registrado para ${company.name}`
              : "Nenhum salário encontrado com esses filtros"
          }
          description="Compartilhe sua faixa salarial e ajude outros trabalhadores a negociar melhor."
          actionLabel="Informar Salário Anônimo"
          onAction={onOpenNewSalary}
        />
      )}
    </div>
  );
};

