import React, { useState, useEffect, useMemo, useRef } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { BRAZIL_STATES } from "../data/brazilLocations";
import {
  BusinessGroup,
  Company,
  Establishment,
  NationalDirectoryDataset,
} from "../types";
import {
  resolveCompanyBadgeColor,
  getCompanyDisplayScore,
} from "../lib/companyMetrics";
import { searchNationalDirectory } from "../lib/directorySearch";
import { Logo } from "./Logo";
import {
  ShieldCheck,
  User as UserIcon,
  LogOut,
  PlusCircle,
  Menu,
  X,
  LogIn,
  Search,
  Star,
  MapPin,
  ArrowUpRight,
  Sun,
  Moon,
  Layers,
  Tag,
  Building2,
} from "lucide-react";

interface HeaderProps {
  companies?: Company[];
  directoryDataset?: NationalDirectoryDataset;
  onOpenNewReview: () => void;
  onOpenNewCompany: () => void;
}

type FlattenedSearchTarget =
  | { kind: "group"; group: BusinessGroup }
  | { kind: "company"; company: Company }
  | { kind: "brand"; label: string; to: string; sublabel: string }
  | { kind: "establishment"; establishment: Establishment; sublabel: string }
  | { kind: "city"; label: string; uf: string; city: string; sublabel: string };

export const Header: React.FC<HeaderProps> = ({
  companies = [],
  directoryDataset,
  onOpenNewReview,
  onOpenNewCompany,
}) => {
  const { currentUser, logout, openAuthModal } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [topSearchQuery, setTopSearchQuery] = useState(searchParams.get("q") || "");
  const [topSearchState, setTopSearchState] = useState(searchParams.get("uf") || "");
  const [autocompleteOpen, setAutocompleteOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (location.pathname === "/empresas" || location.pathname === "/explorar") {
      setTopSearchQuery(searchParams.get("q") || "");
      setTopSearchState(searchParams.get("uf") || "");
    }
  }, [location.pathname, searchParams]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setAutocompleteOpen(false);
      }
    };
    const handleShortcut = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (!isInput && ((e.key === "/" && !e.ctrlKey && !e.metaKey) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"))) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleShortcut);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleShortcut);
    };
  }, []);

  const categorizedResults = useMemo(() => {
    if (directoryDataset) {
      return searchNationalDirectory(directoryDataset, topSearchQuery, {
        stateFilter: topSearchState,
        maxPerCategory: 4,
      });
    }
    const raw = topSearchQuery.trim().toLowerCase();
    if (raw.length < 2 || companies.length === 0) {
      return { groups: [], companies: [], brands: [], establishments: [], cities: [], totalCount: 0 };
    }
    const digits = raw.replace(/\D/g, "");
    const matched = companies
      .filter((c) => {
        if (c.status && c.status !== "approved") return false;
        if (topSearchState && c.state !== topSearchState) return false;
        const nameMatch = c.name.toLowerCase().includes(raw);
        const cityMatch = c.cityName.toLowerCase().includes(raw);
        const segMatch = c.segment.toLowerCase().includes(raw);
        const cnpjMatch = digits.length >= 4 && (c.cnpj || "").replace(/\D/g, "").includes(digits);
        return nameMatch || cityMatch || segMatch || cnpjMatch;
      })
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(raw) ? 1 : 0;
        const bStarts = b.name.toLowerCase().startsWith(raw) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts;
        const diff = (b.ratingsCount || 0) - (a.ratingsCount || 0);
        if (diff !== 0) return diff;
        return (
          (getCompanyDisplayScore(b).score ?? -1) -
          (getCompanyDisplayScore(a).score ?? -1)
        );
      })
      .slice(0, 6);
    return {
      groups: [],
      companies: matched,
      brands: [],
      establishments: [],
      cities: [],
      totalCount: matched.length,
    };
  }, [directoryDataset, companies, topSearchQuery, topSearchState]);

  const flattenedTargets = useMemo<FlattenedSearchTarget[]>(() => {
    const list: FlattenedSearchTarget[] = [];
    for (const g of categorizedResults.groups) {
      list.push({ kind: "group", group: g });
    }
    for (const comp of categorizedResults.companies) {
      list.push({ kind: "company", company: comp });
    }
    for (const b of categorizedResults.brands) {
      list.push({
        kind: "brand",
        label: b.brand.name,
        to: `/marca/${b.brand.slug || b.brand.id}`,
        sublabel: `${b.group ? b.group.tradeName : "Marca comercial"} · ${b.brand.segment}`,
      });
    }
    for (const e of categorizedResults.establishments) {
      list.push({
        kind: "establishment",
        establishment: e.establishment,
        sublabel: `${e.establishment.establishmentType} · ${e.establishment.city}/${e.establishment.state}${
          e.group ? ` · ${e.group.tradeName}` : ""
        }`,
      });
    }
    for (const ct of categorizedResults.cities) {
      list.push({
        kind: "city",
        label: `${ct.city} (${ct.state})`,
        uf: ct.state,
        city: ct.city,
        sublabel: `${ct.establishmentsCount} unid. · ${ct.companiesCount} emp.${
          ct.sampleNames.length > 0 ? ` · Ex.: ${ct.sampleNames.join(", ")}` : ""
        }`,
      });
    }
    return list;
  }, [categorizedResults]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [topSearchQuery, topSearchState]);

  const handleNavigateTarget = (target: FlattenedSearchTarget) => {
    setAutocompleteOpen(false);
    setMobileMenuOpen(false);
    if (target.kind === "group") {
      navigate(`/grupo/${target.group.slug}`);
    } else if (target.kind === "company") {
      navigate(`/empresa/${target.company.slug || target.company.id}`);
    } else if (target.kind === "brand") {
      navigate(target.to);
    } else if (target.kind === "establishment") {
      navigate(`/unidade/${target.establishment.slug || target.establishment.id}`);
    } else {
      navigate(
        `/empresas?uf=${encodeURIComponent(target.uf)}&cidade=${encodeURIComponent(target.city)}`
      );
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleTopSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (autocompleteOpen && activeIndex >= 0 && flattenedTargets[activeIndex]) {
      handleNavigateTarget(flattenedTargets[activeIndex]);
      return;
    }
    setAutocompleteOpen(false);
    setMobileMenuOpen(false);
    const params = new URLSearchParams();
    if (topSearchQuery.trim()) params.set("q", topSearchQuery.trim());
    if (topSearchState) params.set("uf", topSearchState);
    const qs = params.toString();
    navigate(qs ? `/empresas?${qs}` : "/empresas");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!autocompleteOpen || flattenedTargets.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flattenedTargets.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flattenedTargets.length - 1 : prev - 1));
    } else if (e.key === "Escape") {
      setAutocompleteOpen(false);
    }
  };

  const navItems: { path: string; label: string }[] = [
    { path: "/", label: "Início" },
    { path: "/empresas", label: "Empresas" },
    { path: "/salarios", label: "Salários" },
    { path: "/comparar", label: "Comparador" },
    { path: "/entrevistas", label: "Entrevistas" },
    { path: "/explorar", label: "Explorar" },
  ];

  const isRouteActive = (path: string) => {
    if (path === "/") return location.pathname === "/";
    if (path === "/empresas") {
      return (
        location.pathname === "/empresas" ||
        location.pathname.startsWith("/empresa/") ||
        location.pathname.startsWith("/grupo/") ||
        location.pathname.startsWith("/marca/") ||
        location.pathname.startsWith("/unidade/")
      );
    }
    return location.pathname === path;
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xs">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 xl:px-8">
        <div className="flex h-14 items-center justify-between gap-2 xl:gap-4 min-w-0">
          {/* Brand */}
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-2 shrink-0 cursor-pointer"
            aria-label="Empregômetro — Página inicial"
          >
            <Logo className="h-8 sm:h-9 w-auto" idPrefix="hdr" />
          </Link>

          {/* Navigation Links */}
          <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 min-w-0" aria-label="Navegação principal">
            {navItems.map((item) => {
              const isActive = isRouteActive(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`px-2 xl:px-3 py-1.5 text-xs xl:text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? "text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60"
                      : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            {currentUser?.role === "admin" && (
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className={`px-2 xl:px-3 py-1.5 text-xs xl:text-sm font-semibold rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isRouteActive("/admin")
                    ? "text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60"
                    : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Moderação</span>
              </Link>
            )}
          </nav>

          {/* Primary CTAs & Account */}
          <div className="flex items-center gap-1.5 xl:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenNewCompany}
              className="hidden lg:inline-flex items-center gap-1 px-2.5 xl:px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs xl:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <span>Cadastrar Empresa</span>
            </button>

            <button
              type="button"
              onClick={onOpenNewReview}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 xl:px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs xl:text-sm font-bold whitespace-nowrap shrink-0 shadow-xs transition-colors cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0" />
              <span>Avaliar Empresa</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Alternar para tema claro" : "Alternar para tema escuro"}
              aria-label={theme === "dark" ? "Alternar para tema claro" : "Alternar para tema escuro"}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {currentUser ? (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/perfil"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2 px-2.5 py-1 rounded-lg border text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isRouteActive("/perfil")
                      ? "border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
                  }`}
                >
                  {currentUser.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.realName}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-slate-900 dark:bg-slate-700 text-white flex items-center justify-center text-xs font-bold">
                      {currentUser.realName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="hidden xl:inline max-w-[110px] truncate">
                    {currentUser.realName.split(" ")[0]}
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={() => logout()}
                  title="Sair da conta"
                  aria-label="Sair da conta"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Entrar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Abrir menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden py-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              {navItems.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`px-3 py-2 rounded-lg text-sm font-semibold text-left cursor-pointer ${
                    isRouteActive(item.path)
                      ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
              {currentUser?.role === "admin" && (
                <Link
                  to="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 rounded-lg text-sm font-semibold text-left text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 cursor-pointer"
                >
                  Moderação
                </Link>
              )}
            </div>

            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenNewReview();
                }}
                className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Avaliar Empresa</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenNewCompany();
                }}
                className="w-full py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold cursor-pointer"
              >
                Cadastrar Empresa
              </button>
              {currentUser && (
                <Link
                  to="/perfil"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserIcon className="w-4 h-4" />
                  <span>Meu Perfil</span>
                </Link>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Compact Always-Visible Top Search Bar with Instant Autocomplete */}
      <div className="border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-950/80">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 xl:px-8 py-1.5">
          <form
            onSubmit={handleTopSearchSubmit}
            className="flex items-center gap-2"
            role="search"
            aria-label="Pesquisar empresas no Empregômetro"
          >
            <div ref={searchContainerRef} className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={topSearchQuery}
                onFocus={() => setAutocompleteOpen(true)}
                onChange={(e) => {
                  setTopSearchQuery(e.target.value);
                  setAutocompleteOpen(true);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Busque grupo, empresa, marca, unidade, cidade ou CNPJ... (/)"
                aria-label="Buscar grupo, empresa, marca, unidade, cidade ou CNPJ"
                aria-autocomplete="list"
                aria-expanded={autocompleteOpen && flattenedTargets.length > 0}
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-600"
              />

              {autocompleteOpen && flattenedTargets.length > 0 && (
                <div
                  role="listbox"
                  aria-label="Resultados categorizados"
                  className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg overflow-hidden z-50 max-h-[75vh] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800"
                >
                  {categorizedResults.groups.length > 0 && (
                    <div>
                      <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Grupos empresariais
                      </div>
                      {categorizedResults.groups.map((grp) => {
                        const flatIdx = flattenedTargets.findIndex(
                          (t) => t.kind === "group" && t.group.id === grp.id
                        );
                        const isHighlighted = flatIdx === activeIndex;
                        return (
                          <button
                            key={grp.id}
                            type="button"
                            role="option"
                            aria-selected={isHighlighted}
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() => handleNavigateTarget({ kind: "group", group: grp })}
                            className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                              isHighlighted
                                ? "bg-blue-50 dark:bg-blue-950/60"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/70"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-black text-xs flex items-center justify-center shrink-0">
                                <Layers className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {grp.tradeName}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  Grupo Empresarial · {grp.economicSectors.join(", ")} · {grp.originCountry}
                                </p>
                              </div>
                            </div>
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {categorizedResults.companies.length > 0 && (
                    <div>
                      <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Empresas
                      </div>
                      {categorizedResults.companies.map((comp) => {
                        const flatIdx = flattenedTargets.findIndex(
                          (t) => t.kind === "company" && t.company.id === comp.id
                        );
                        const isHighlighted = flatIdx === activeIndex;
                        return (
                          <button
                            key={comp.id}
                            type="button"
                            role="option"
                            aria-selected={isHighlighted}
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() => handleNavigateTarget({ kind: "company", company: comp })}
                            className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                              isHighlighted
                                ? "bg-blue-50 dark:bg-blue-950/60"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/70"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {comp.logoUrl ? (
                                <img
                                  src={comp.logoUrl}
                                  alt={comp.name}
                                  referrerPolicy="no-referrer"
                                  className="w-8 h-8 rounded-lg object-contain bg-slate-50 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 shrink-0"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                  }}
                                />
                              ) : (
                                <div
                                  className={`w-8 h-8 rounded-lg ${resolveCompanyBadgeColor(
                                    comp.badgeBgColor
                                  )} text-white font-black text-xs flex items-center justify-center shrink-0`}
                                >
                                  {comp.name.charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {comp.name}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                                  <MapPin className="w-3 h-3 shrink-0" />
                                  <span>
                                    {comp.cityName}, {comp.state} · {comp.segment}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {(() => {
                                const ds = getCompanyDisplayScore(comp);
                                return (
                                  <span
                                    className={`inline-flex items-center gap-1 text-xs font-extrabold tabular-nums ${
                                      ds.sourceType === "external"
                                        ? "text-blue-700 dark:text-blue-400"
                                        : ds.sourceType === "none"
                                        ? "text-slate-500 dark:text-slate-400"
                                        : "text-amber-700 dark:text-amber-400"
                                    }`}
                                  >
                                    <Star
                                      className={`w-3.5 h-3.5 ${
                                        ds.sourceType === "external"
                                          ? "fill-blue-500 text-blue-600 dark:text-blue-400"
                                          : ds.sourceType === "none"
                                          ? "text-slate-400 dark:text-slate-500"
                                          : "fill-amber-400 text-amber-500"
                                      }`}
                                    />
                                    <span>
                                      {ds.score !== null ? ds.score.toFixed(1) : "S/N"}
                                    </span>
                                  </span>
                                );
                              })()}
                              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {categorizedResults.brands.length > 0 && (
                    <div>
                      <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Marcas
                      </div>
                      {categorizedResults.brands.map((item) => {
                        const flatIdx = flattenedTargets.findIndex(
                          (t) => t.kind === "brand" && t.label === item.brand.name
                        );
                        const isHighlighted = flatIdx === activeIndex;
                        const targetObj = flattenedTargets[flatIdx];
                        return (
                          <button
                            key={item.brand.id}
                            type="button"
                            role="option"
                            aria-selected={isHighlighted}
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() => targetObj && handleNavigateTarget(targetObj)}
                            className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                              isHighlighted
                                ? "bg-blue-50 dark:bg-blue-950/60"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/70"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
                                <Tag className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {item.brand.name}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  Marca · {item.group ? item.group.tradeName : item.brand.segment}
                                </p>
                              </div>
                            </div>
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {categorizedResults.establishments.length > 0 && (
                    <div>
                      <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Unidades e estabelecimentos
                      </div>
                      {categorizedResults.establishments.map((item) => {
                        const flatIdx = flattenedTargets.findIndex(
                          (t) =>
                            t.kind === "establishment" &&
                            t.establishment.id === item.establishment.id
                        );
                        const isHighlighted = flatIdx === activeIndex;
                        const targetObj = flattenedTargets[flatIdx];
                        return (
                          <button
                            key={item.establishment.id}
                            type="button"
                            role="option"
                            aria-selected={isHighlighted}
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() => targetObj && handleNavigateTarget(targetObj)}
                            className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                              isHighlighted
                                ? "bg-blue-50 dark:bg-blue-950/60"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/70"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                                <Building2 className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {item.establishment.unitName}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {item.establishment.establishmentType} · {item.establishment.city}/
                                  {item.establishment.state}
                                  {item.group ? ` · ${item.group.tradeName}` : ""}
                                </p>
                              </div>
                            </div>
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {categorizedResults.cities.length > 0 && (
                    <div>
                      <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Cidades e regiões
                      </div>
                      {categorizedResults.cities.map((ct) => {
                        const flatIdx = flattenedTargets.findIndex(
                          (t) => t.kind === "city" && t.uf === ct.state && t.city === ct.city
                        );
                        const isHighlighted = flatIdx === activeIndex;
                        const targetObj = flattenedTargets[flatIdx];
                        return (
                          <button
                            key={ct.key}
                            type="button"
                            role="option"
                            aria-selected={isHighlighted}
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() => targetObj && handleNavigateTarget(targetObj)}
                            className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                              isHighlighted
                                ? "bg-blue-50 dark:bg-blue-950/60"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/70"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
                                <MapPin className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {ct.city} ({ct.state})
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                                  {ct.establishmentsCount} unidade(s) · {ct.companiesCount} empresa(s)
                                  {ct.sampleNames.length > 0 ? ` · ${ct.sampleNames.join(", ")}` : ""}
                                </p>
                              </div>
                            </div>
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <select
              value={topSearchState}
              onChange={(e) => setTopSearchState(e.target.value)}
              aria-label="Filtrar por estado"
              className="hidden sm:block h-9 w-40 md:w-44 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shrink-0"
            >
              <option value="">Todos os Estados (UF)</option>
              {BRAZIL_STATES.map((st) => (
                <option key={st.uf} value={st.uf}>
                  {st.name} ({st.uf})
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="h-9 px-3.5 sm:px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Buscar</span>
            </button>
          </form>
        </div>
      </div>
    </header>
  );
};
