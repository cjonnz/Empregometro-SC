import React, { useState, useMemo } from "react";
import { Search } from "lucide-react";
import { Company } from "../types";

interface SearchableCompanySelectProps {
  companies: Company[];
  value: string;
  onChange: (companyId: string) => void;
  ariaLabel: string;
  includeAllOption?: boolean;
  allLabel?: string;
  excludeId?: string;
  extraOption?: { value: string; label: string };
  accentClass?: string;
  placeholder?: string;
}

export const SearchableCompanySelect: React.FC<SearchableCompanySelectProps> = ({
  companies,
  value,
  onChange,
  ariaLabel,
  includeAllOption = false,
  allLabel = "Todas as Empresas",
  excludeId,
  extraOption,
  accentClass = "border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800",
  placeholder = "Filtrar lista de empresas por nome ou cidade...",
}) => {
  const [filterText, setFilterText] = useState("");

  const filteredOptions = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return companies.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.cityName.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q)
      );
    });
  }, [companies, filterText]);

  return (
    <div className="space-y-2">
      {companies.length > 6 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder={placeholder}
            aria-label={`Buscar opção para ${ariaLabel}`}
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      )}

      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-bold text-slate-900 dark:text-slate-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600 ${accentClass}`}
      >
        {includeAllOption && <option value="all">{allLabel}</option>}
        {filteredOptions.map((c) => (
          <option key={c.id} value={c.id} disabled={Boolean(excludeId && c.id === excludeId)}>
            {c.name} ({c.cityName} - {c.state})
          </option>
        ))}
        {filteredOptions.length === 0 && !extraOption && (
          <option value="" disabled>
            Nenhuma empresa corresponde ao filtro
          </option>
        )}
        {extraOption && <option value={extraOption.value}>{extraOption.label}</option>}
      </select>
    </div>
  );
};
