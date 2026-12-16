import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  Building2,
  Globe,
  CheckCircle2,
  AlertCircle,
  Link as LinkIcon,
  RefreshCw,
  Search,
  Hash,
} from "lucide-react";
import { Company, UFState, CompanySegment } from "../types";
import { createCompanyInFirestore, slugifyCompanyName } from "../lib/firebase";
import { safeExternalUrl, normalizeLocationName } from "../lib/companyMetrics";
import { useAuth } from "../context/AuthContext";
import { autofillFromUrl } from "../lib/urlAutofill";
import {
  BRAZIL_STATES,
  COMPANY_SEGMENTS,
  IbgeCityRecord,
  fetchCityRecordsByUF,
  getFallbackCities,
  formatCNPJ,
  lookupCNPJ,
} from "../data/brazilLocations";

interface NewCompanyModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCompanies?: Company[];
  onCompanyCreated?: (company: Company) => void;
}

export const NewCompanyModal: React.FC<NewCompanyModalProps> = ({
  isOpen,
  onClose,
  existingCompanies = [],
  onCompanyCreated,
}) => {
  const { currentUser, openAuthModal, showToast } = useAuth();

  const [cnpj, setCnpj] = useState("");
  const [lookingUpCnpj, setLookingUpCnpj] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [name, setName] = useState("");
  const [state, setState] = useState<UFState>("SP");
  const [cityName, setCityName] = useState("São Paulo");
  const [cityRecords, setCityRecords] = useState<IbgeCityRecord[]>(
    getFallbackCities("SP").map((nome) => ({ id: "", nome }))
  );
  const [loadingCities, setLoadingCities] = useState(false);
  const [segment, setSegment] = useState<CompanySegment>("Tecnologia");
  const [description, setDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [isAutofilling, setIsAutofilling] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<string>("");

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingCities(true);
    fetchCityRecordsByUF(state).then((records) => {
      if (!active) return;
      // Deduplicação normalizada garantida contra variações de acento ou caixa
      const dedupedMap = new Map<string, IbgeCityRecord>();
      for (const rec of records) {
        const normKey = rec.id ? `ibge:${rec.id}` : `name:${normalizeLocationName(rec.nome)}`;
        if (!dedupedMap.has(normKey)) {
          dedupedMap.set(normKey, rec);
        }
      }
      const deduped = Array.from(dedupedMap.values());
      setCityRecords(deduped);

      const matched = deduped.find(
        (r) => normalizeLocationName(r.nome) === normalizeLocationName(cityName)
      );
      if (matched) {
        setCityName(matched.nome);
      } else if (deduped.length > 0) {
        setCityName(deduped[0].nome);
      }
      setLoadingCities(false);
    });
    return () => {
      active = false;
    };
  }, [state, isOpen]);

  const resolvedCityRecord = useMemo(() => {
    return cityRecords.find(
      (r) => normalizeLocationName(r.nome) === normalizeLocationName(cityName)
    );
  }, [cityRecords, cityName]);

  useEffect(() => {
    const cleanCnpj = cnpj.replace(/\D/g, "");
    const normName = normalizeLocationName(name);
    const normCity = normalizeLocationName(cityName);
    const cleanSlug = slugifyCompanyName(name);

    const match = existingCompanies.find((c) => {
      if (cleanCnpj.length === 14 && c.cnpj?.replace(/\D/g, "") === cleanCnpj) {
        return true;
      }
      if (
        normName.length >= 3 &&
        c.state === state &&
        normalizeLocationName(c.cityName) === normCity &&
        (normalizeLocationName(c.name) === normName || c.slug === cleanSlug)
      ) {
        return true;
      }
      return false;
    });

    if (match) {
      setDuplicateWarning(
        `A empresa "${match.name}" (${match.cityName} - ${match.state}) já está cadastrada.`
      );
    } else {
      setDuplicateWarning("");
    }
  }, [cnpj, name, cityName, state, existingCompanies]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCnpjLookup = async () => {
    if (!cnpj.trim()) return;
    setLookingUpCnpj(true);
    const res = await lookupCNPJ(cnpj);
    setLookingUpCnpj(false);

    if (res.error) {
      showToast(res.error, "error");
      return;
    }

    if (res.data) {
      setCnpj(res.data.cnpj);
      setName(res.data.nomeFantasia || res.data.razaoSocial);
      const targetUf = res.data.uf;
      setState(targetUf);

      const ufRecords = await fetchCityRecordsByUF(targetUf);
      setCityRecords(ufRecords);

      if (res.data.municipio) {
        const matchedCity = ufRecords.find(
          (r) => normalizeLocationName(r.nome) === normalizeLocationName(res.data!.municipio)
        );
        setCityName(matchedCity ? matchedCity.nome : res.data.municipio.trim());
      }
      if (!description.trim() && res.data.cnaeDescricao) {
        setDescription(`Atuação registrada em: ${res.data.cnaeDescricao}.`);
      }
      showToast("Dados empresariais carregados a partir do CNPJ (apenas para identificação).", "success");
    }
  };

  const handleAutofill = (rawUrl: string) => {
    if (!rawUrl.trim()) return;
    setIsAutofilling(true);
    const res = autofillFromUrl(rawUrl);
    if (res) {
      if (!name.trim()) setName(res.cleanName);
      setLogoUrl(res.logoUrl);
      setSegment(res.segment);
      if (!description.trim()) setDescription(res.description);
      setWebsiteUrl(res.websiteUrl);
      showToast(`Dados preenchidos a partir de ${res.domain}.`, "success");
    }
    setIsAutofilling(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentUser) {
      showToast("Entre com sua conta Google para cadastrar uma empresa.", "info");
      openAuthModal();
      return;
    }

    if (currentUser.isSuspended) {
      showToast("Sua conta está suspensa para novos cadastros. Contate a moderação.", "error");
      return;
    }

    if (duplicateWarning) {
      showToast(duplicateWarning, "error");
      return;
    }

    if (!name.trim() || !cityName.trim() || description.trim().length < 10) {
      showToast("Preencha o nome, município e descrição (mínimo 10 caracteres).", "error");
      return;
    }

    const sanitizedWebsite = websiteUrl.trim() ? safeExternalUrl(websiteUrl.trim()) : "";
    if (websiteUrl.trim() && !sanitizedWebsite) {
      showToast("Informe uma URL oficial válida começando com http:// ou https://.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const canonicalCity = resolvedCityRecord?.nome || cityName.trim();
      const created = await createCompanyInFirestore(
        {
          name: name.trim(),
          slug: slugifyCompanyName(name),
          cnpj: cnpj.trim() || undefined,
          websiteUrl: sanitizedWebsite || undefined,
          logoUrl: logoUrl || undefined,
          state,
          cityName: canonicalCity,
          ...(resolvedCityRecord?.id ? { cityIbgeId: resolvedCityRecord.id } : {}),
          segment,
          description: description.trim(),
          badgeBgColor: "bg-blue-600",
        },
        currentUser.id,
        currentUser.role === "admin"
      );

      showToast(
        currentUser.role === "admin"
          ? `Empresa "${created.name}" publicada no catálogo nacional.`
          : `Empresa "${created.name}" enviada para conferência da moderação.`,
        "success"
      );
      if (onCompanyCreated) onCompanyCreated(created);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("DUPLICATE_CNPJ")) {
        showToast("Já existe uma empresa cadastrada com este CNPJ.", "error");
      } else if (msg.includes("DUPLICATE_COMPANY")) {
        showToast("Esta empresa já existe nesta cidade e estado.", "error");
      } else {
        showToast("Não foi possível concluir o cadastro agora. Verifique os campos.", "error");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-company-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 sm:p-7 max-h-[92vh] overflow-y-auto text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 id="new-company-modal-title" className="font-extrabold text-xl text-slate-900 dark:text-white">
                Cadastrar Nova Empresa
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Empresas não possuem acesso ou login; o registro serve apenas para avaliação dos trabalhadores.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-2 rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 mt-5">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
            <label className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 text-sm">
              <Hash className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>CNPJ (Opcional — validação auxiliar contra duplicidade)</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={cnpj}
                onChange={(e) => setCnpj(formatCNPJ(e.target.value))}
                placeholder="00.000.000/0001-00"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-medium tabular-nums"
              />
              <button
                type="button"
                onClick={handleCnpjLookup}
                disabled={lookingUpCnpj || cnpj.replace(/\D/g, "").length !== 14}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-800 dark:text-slate-200 text-sm font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {lookingUpCnpj ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>Consultar</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 text-sm">
              <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Site Oficial (Opcional)</span>
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <LinkIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
                <input
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://empresa.com.br"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => handleAutofill(websiteUrl)}
                disabled={isAutofilling || !websiteUrl}
                className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-50 text-white text-sm font-semibold shrink-0 cursor-pointer"
              >
                {isAutofilling ? "Buscando..." : "Preencher"}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-800 dark:text-slate-200 text-sm mb-1.5">
              Nome Comercial ou Razão Social *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Supermercados União, Metalúrgica Sul..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-semibold"
            />
          </div>

          {duplicateWarning && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{duplicateWarning}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-800 dark:text-slate-200 text-sm mb-1.5">
                Estado (26 UFs + DF) *
              </label>
              <select
                value={state}
                onChange={(e) => setState(e.target.value as UFState)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
              >
                {BRAZIL_STATES.map((s) => (
                  <option key={s.uf} value={s.uf}>
                    {s.name} ({s.uf})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-800 dark:text-slate-200 text-sm mb-1.5">
                Município (Base IBGE) *
              </label>
              <select
                value={resolvedCityRecord?.nome || cityName}
                onChange={(e) => setCityName(e.target.value)}
                disabled={loadingCities}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
              >
                {cityRecords.map((c) => (
                  <option key={c.id || c.nome} value={c.nome}>
                    {c.nome}
                  </option>
                ))}
                {!resolvedCityRecord && cityName && (
                  <option value={cityName}>{cityName}</option>
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-800 dark:text-slate-200 text-sm mb-1.5">
              Setor de Atuação *
            </label>
            <select
              value={segment}
              onChange={(e) => setSegment(e.target.value as CompanySegment)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
            >
              {COMPANY_SEGMENTS.map((seg) => (
                <option key={seg} value={seg}>
                  {seg}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-800 dark:text-slate-200 text-sm mb-1.5">
              Descrição da Atividade *
            </label>
            <textarea
              required
              minLength={10}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descreva o ramo de atuação da empresa no Brasil..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || Boolean(duplicateWarning)}
              className="px-6 py-2.5 rounded-xl font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm flex items-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? "Salvando..." : "Cadastrar Empresa"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
