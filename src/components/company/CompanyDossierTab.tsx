import React from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  MapPin,
  Scale,
  Gift,
  Sparkles,
  History,
  FileSearch,
  ExternalLink,
  AlertTriangle,
  Banknote,
  Star,
  Info,
  CheckCircle2,
  HelpCircle,
  ArrowUpRight,
} from "lucide-react";
import { BusinessGroup, Company, Establishment, LegalClassification } from "../../types";
import { safeExternalUrl } from "../../lib/companyMetrics";
import {
  JOINVILLE_MUNICIPAL_INDICATORS,
  JOINVILLE_MUNICIPAL_DISCLAIMER,
} from "../../data/municipalIndicators";

interface CompanyDossierTabProps {
  company: Company;
  parentGroup?: BusinessGroup | null;
  companyEstablishments?: Establishment[];
  onOpenNewReview: () => void;
}

const LEGAL_STATUS_LABEL: Record<
  LegalClassification,
  { label: string; badgeClass: string }
> = {
  termo_de_ajuste_tac: {
    label: "TAC — Termo de Ajustamento de Conduta",
    badgeClass: "bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-800",
  },
  condenacao_1_instancia_passivel_recurso: {
    label: "Condenação em 1ª instância (passível de recurso)",
    badgeClass: "bg-orange-50 dark:bg-orange-950/60 text-orange-900 dark:text-orange-300 border-orange-300 dark:border-orange-800",
  },
  condenacao_coletiva_publica: {
    label: "Condenação coletiva pública",
    badgeClass: "bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-300 border-rose-300 dark:border-rose-800",
  },
  acao_civil_publica: {
    label: "Ação Civil Pública (ACP)",
    badgeClass: "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800",
  },
  investigacao_ou_sem_registro: {
    label: "Registro em apuração / sem trânsito confirmado",
    badgeClass: "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700",
  },
};

const CONFIDENCE_BADGE: Record<
  "alto" | "medio" | "baixo",
  { label: string; badgeClass: string }
> = {
  alto: {
    label: "Nível de confiança: Alto",
    badgeClass: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  },
  medio: {
    label: "Nível de confiança: Médio",
    badgeClass: "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  },
  baixo: {
    label: "Nível de confiança: Baixo (amostra limitada)",
    badgeClass: "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800",
  },
};

const AVAILABILITY_BADGE: Record<
  "disponivel" | "parcial" | "sem_registros_publicos",
  { label: string; dotClass: string; textClass: string }
> = {
  disponivel: {
    label: "Evidência disponível",
    dotClass: "bg-emerald-500",
    textClass: "text-emerald-800 dark:text-emerald-400",
  },
  parcial: {
    label: "Cobertura parcial",
    dotClass: "bg-amber-500",
    textClass: "text-amber-800 dark:text-amber-400",
  },
  sem_registros_publicos: {
    label: "Sem registros suficientes",
    dotClass: "bg-slate-400",
    textClass: "text-slate-600 dark:text-slate-400",
  },
};

function formatBrl(val?: number | null): string {
  if (!val || val <= 0) return "—";
  return val.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

export const CompanyDossierTab: React.FC<CompanyDossierTabProps> = ({
  company,
  parentGroup,
  companyEstablishments = [],
  onOpenNewReview,
}) => {
  const confidenceMeta = company.confidenceLevel
    ? CONFIDENCE_BADGE[company.confidenceLevel]
    : null;
  const isJoinville =
    company.cityIbgeId === "4209102" ||
    company.cityName.toLowerCase().includes("joinville");

  return (
    <div className="space-y-6">
      {/* 1. Corporate Identity & Units */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>Identificação Corporativa e Unidades</span>
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              Dados oficiais de registro empresarial, histórico de marcas e localização verificada.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {confidenceMeta && (
              <span
                className={`px-3 py-1 rounded-lg border text-xs font-bold ${confidenceMeta.badgeClass}`}
              >
                {confidenceMeta.label}
              </span>
            )}
            {company.lastAuditDate && (
              <span className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                Auditoria: {company.lastAuditDate}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Razão Social
            </span>
            <p className="font-bold text-slate-900 dark:text-slate-100">{company.legalName || company.name}</p>
            {company.previousNames && company.previousNames.length > 0 && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Denominação anterior: {company.previousNames.join(", ")}
              </p>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              CNPJ &amp; Situação Cadastral
            </span>
            <p className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {company.cnpj || "Não informado"}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {company.registrationStatus || "Ativa (consulta pública)"}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Porte &amp; Quadro Estimado
            </span>
            <p className="font-bold text-slate-900 dark:text-slate-100">
              {company.companySize || "Não confirmado nas fontes abertas"}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {company.headcountEstimate || "Headcount local não divulgado"}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              CNAE Principal &amp; Fundação
            </span>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {company.cnae || "Não especificado nas fontes"}
            </p>
            {company.foundedYear && (
              <p className="text-xs text-slate-600 dark:text-slate-300">Fundação / abertura: {company.foundedYear}</p>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Grupo Econômico &amp; Marcas
            </span>
            {parentGroup ? (
              <Link
                to={`/grupo/${parentGroup.slug}`}
                className="font-bold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                <span>{parentGroup.tradeName}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <p className="font-bold text-slate-900 dark:text-slate-100">
                {company.economicGroup || company.legalName || company.name}
              </p>
            )}
            {company.brands && company.brands.length > 0 && (
              <p className="text-xs text-slate-600 dark:text-slate-300">Marcas: {company.brands.join(" · ")}</p>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Endereço Principal &amp; Georreferência
            </span>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {company.mainAddress || `${company.cityName} - ${company.state}`}
            </p>
            {company.coordinates && (
              <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                Lat {company.coordinates.lat.toFixed(4)}, Lng {company.coordinates.lng.toFixed(4)}{" "}
                (precisão: {company.coordinates.precision})
              </p>
            )}
          </div>
        </div>

        {companyEstablishments.length > 0 ? (
          <div className="space-y-2.5 pt-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Estabelecimentos no Diretório Nacional ({companyEstablishments.length})</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {companyEstablishments.map((est) => (
                <Link
                  key={est.id}
                  to={`/unidade/${est.slug || est.id}`}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:border-blue-400 dark:hover:border-blue-600 transition-colors space-y-1 block"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      {est.unitName}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 text-[11px] font-bold shrink-0">
                      {est.establishmentType}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {est.city}/{est.state}
                    {est.address ? ` · ${est.address}` : " · Endereço detalhado em verificação"}
                  </p>
                  <p className="text-[11px] font-bold text-blue-700 dark:text-blue-400 inline-flex items-center gap-1">
                    <span>Ver perfil da unidade</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </p>
                </Link>
              ))}
            </div>
          </div>
        ) : (
          company.units &&
          company.units.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Unidades Mapeadas em {company.cityName}</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {company.units.map((u) => (
                  <div
                    key={u.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-slate-100">{u.name}</span>
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 text-[11px] font-bold">
                        {u.unitType}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{u.address}</p>
                    {u.cnpj && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold tabular-nums">
                        CNPJ da unidade: {u.cnpj}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )
        )}
      </section>

      {/* 2. External Benchmarks Separated by Platform */}
      {company.externalBenchmarks && company.externalBenchmarks.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h2 className="text-xl font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Star className="w-5 h-5 text-amber-500" />
              <span>Benchmarks de Portais Externos (Separados por Plataforma)</span>
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              Referências públicas externas nunca são misturadas com a nota interna construída pelos trabalhadores no Empregômetro.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {company.externalBenchmarks.map((bm, idx) => {
              const link = safeExternalUrl(bm.sourceUrl || undefined);
              return (
                <div
                  key={`${bm.source}-${idx}`}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-sm text-slate-900 dark:text-slate-100">{bm.source}</span>
                    {bm.rating !== null && (
                      <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-black text-blue-700 dark:text-blue-400 tabular-nums">
                        {bm.rating.toFixed(1)} / {bm.scaleMax}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Escopo: {bm.profileScope}
                    {bm.referencePeriod ? ` · Período: ${bm.referencePeriod}` : ""}
                  </p>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{bm.summary}</p>
                  {link && (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline pt-1"
                    >
                      <span>Consultar fonte externa</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Formal Benefits vs Internal Perks */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Gift className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>Benefícios Formais Mapeados</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Benefícios estruturais e contratuais (saúde, alimentação, fretado, PLR/PPR).
            </p>
          </div>

          {company.formalBenefits && company.formalBenefits.length > 0 ? (
            <ul className="space-y-3">
              {company.formalBenefits.map((b, i) => (
                <li
                  key={`${b.name}-${i}`}
                  className="p-3.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/35 border border-emerald-100 dark:border-emerald-900/60 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{b.name}</span>
                    </span>
                    <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 shrink-0">
                      {b.category}
                    </span>
                  </div>
                  {b.details && <p className="text-xs text-slate-700 dark:text-slate-300 pl-5">{b.details}</p>}
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-5">Fonte: {b.sourceName}</p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300 flex items-center justify-between gap-3">
              <span>Benefícios formais não localizados com precisão nas fontes abertas.</span>
              <button
                type="button"
                onClick={onOpenNewReview}
                className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
              >
                Informar no relato
              </button>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>Vantagens Internas e Programas</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Descontos internos, escolas técnicas, programas de clima e diferenciais práticos.
            </p>
          </div>

          {company.internalPerks && company.internalPerks.length > 0 ? (
            <ul className="space-y-3">
              {company.internalPerks.map((p, i) => (
                <li
                  key={`${p.name}-${i}`}
                  className="p-3.5 rounded-xl bg-blue-50/50 dark:bg-blue-950/35 border border-blue-100 dark:border-blue-900/60 space-y-1"
                >
                  <span className="font-bold text-sm text-slate-900 dark:text-slate-100 block">{p.name}</span>
                  <p className="text-xs text-slate-700 dark:text-slate-300">{p.details}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Fonte: {p.sourceName}</p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300">
              Nenhuma vantagem interna específica registrada nas fontes abertas consultadas até o momento.
            </div>
          )}
        </div>
      </section>

      {/* 4. Researched Salary Ranges */}
      {company.researchedSalaries && company.researchedSalaries.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Banknote className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>Faixas Salariais em Fontes Públicas Pesquisadas</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Valores de referência coletados em portais de emprego públicos; representam amostras históricas de cargos específicos.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-700 text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">Cargo</th>
                  <th className="py-2.5 pr-4">Nível</th>
                  <th className="py-2.5 pr-4">Faixa / Referência Mensal</th>
                  <th className="py-2.5">Fonte Pública</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {company.researchedSalaries.map((sal, i) => {
                  const rangeLabel = sal.monthlySalary
                    ? formatBrl(sal.monthlySalary)
                    : sal.salaryMin && sal.salaryMax
                    ? `${formatBrl(sal.salaryMin)} – ${formatBrl(sal.salaryMax)}`
                    : "Não confirmado";
                  return (
                    <tr key={`${sal.role}-${i}`}>
                      <td className="py-3 pr-4 font-bold text-slate-900 dark:text-slate-100">{sal.role}</td>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">{sal.level || "Geral"}</td>
                      <td className="py-3 pr-4 font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {rangeLabel}
                      </td>
                      <td className="py-3 text-xs text-slate-600 dark:text-slate-400">
                        {sal.sourceName}
                        {sal.periodLabel ? ` (${sal.periodLabel})` : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 5. MPT-SC / Labor Proceedings */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 space-y-4">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <Scale className="w-5 h-5 text-slate-800 dark:text-slate-200" />
            <span>Processos Trabalhistas Públicos &amp; Atuação MPT-SC</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Classificação jurídica estrita distinguindo TAC, ação civil pública, condenação em 1ª instância (passível de recurso) e decisões coletivas.
          </p>
        </div>

        {company.laborProceedings && company.laborProceedings.length > 0 ? (
          <div className="space-y-3">
            {company.laborProceedings.map((proc) => {
              const statusMeta = LEGAL_STATUS_LABEL[proc.statusClassification];
              const url = safeExternalUrl(proc.sourceUrl || undefined);
              return (
                <div
                  key={proc.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100">{proc.organOrCourt}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-md border text-xs font-bold ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Objeto: {proc.scope}
                    {proc.referenceYear ? ` · Referência: ${proc.referenceYear}` : ""}
                  </p>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{proc.summary}</p>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
                    <span>Fonte: {proc.sourceName}</span>
                    {url && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-700 dark:text-blue-400 font-bold hover:underline inline-flex items-center gap-1"
                      >
                        <span>Portal oficial</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300">
            Nenhum processo coletivo trabalhista ou TAC específico no MPT-SC foi localizado com confirmação pública nesta auditoria. Isso não exclui eventuais reclamatórias individuais na Justiça do Trabalho.
          </div>
        )}
      </section>

      {/* 6. Historical Period Coverage & Research Gaps */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {company.historicalCoverage && company.historicalCoverage.length > 0 && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <History className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>Cobertura Histórica (2016–2026)</span>
            </h2>

            <div className="space-y-3">
              {company.historicalCoverage.map((hc) => {
                const av = AVAILABILITY_BADGE[hc.availability];
                return (
                  <div
                    key={hc.period}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/70 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-sm text-slate-900 dark:text-slate-100 tabular-nums">
                        {hc.period}
                      </span>
                      <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${av.textClass}`}>
                        <span className={`w-2 h-2 rounded-full ${av.dotClass}`} />
                        <span>{av.label}</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{hc.summary}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="space-y-3">
            <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <FileSearch className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>Fontes Rastreáveis e Confiabilidade</span>
            </h2>
            {company.publicSources && company.publicSources.length > 0 ? (
              <ul className="space-y-2">
                {company.publicSources.map((src) => {
                  const url = safeExternalUrl(src.url || undefined);
                  return (
                    <li
                      key={src.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-bold text-slate-900 dark:text-slate-100 truncate">{src.title}</p>
                        <p className="text-slate-500 dark:text-slate-400">
                          Grau de confiabilidade:{" "}
                          <strong className="text-slate-800 dark:text-slate-200">{src.reliabilityGrade}</strong>
                          {src.referencePeriod ? ` · ${src.referencePeriod}` : ""}
                        </p>
                      </div>
                      {url && (
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-700 dark:text-blue-400 font-bold hover:underline shrink-0 inline-flex items-center gap-1"
                        >
                          <span>Abrir</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-300">Fontes cadastrais básicas verificadas.</p>
            )}
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Lacunas Documentadas (Transparência Metodológica)</span>
            </h3>
            {company.researchGaps && company.researchGaps.length > 0 ? (
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                {company.researchGaps.map((gap, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>{gap}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Nenhuma lacuna crítica registrada além da necessidade contínua de relatos diretos.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 7. Strictly Separated Municipal Indicators (Joinville) */}
      {isJoinville && (
        <section className="rounded-2xl bg-slate-900 text-white p-6 sm:p-7 space-y-4">
          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-300">
              Contexto Territorial Separado — IBGE 4209102
            </span>
            <h2 className="text-xl font-black text-white">
              Indicadores do Mercado de Trabalho de Joinville (SC)
            </h2>
            <p className="text-xs text-slate-300 flex items-start gap-2">
              <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>{JOINVILLE_MUNICIPAL_DISCLAIMER}</span>
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {JOINVILLE_MUNICIPAL_INDICATORS.map((ind) => (
              <div
                key={ind.id}
                className="p-4 rounded-xl bg-white/5 border border-white/15 space-y-1"
              >
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  {ind.referencePeriod}
                </span>
                <p className="text-base font-black text-white">{ind.metricValue}</p>
                <p className="text-xs font-bold text-blue-200">{ind.title}</p>
                <p className="text-[11px] text-slate-300 leading-relaxed">{ind.scopeNote}</p>
                <p className="text-[10px] text-slate-400 pt-1">
                  Fonte: {ind.sourceName} (Grau {ind.reliabilityGrade})
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
