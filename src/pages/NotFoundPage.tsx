import React from "react";
import { Link } from "react-router-dom";
import { Search, Home, Building2 } from "lucide-react";
import { SEO } from "../components/SEO";

export const NotFoundPage: React.FC = () => {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-6 text-slate-900 dark:text-slate-100">
      <SEO
        title="Página não encontrada (404) — Empregômetro"
        description="O endereço acessado não existe ou foi removido do Empregômetro."
        noindex
      />

      <div className="p-8 sm:p-12 rounded-3xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 flex items-center justify-center mx-auto font-black text-2xl">
          404
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
            Página não encontrada
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
            O endereço solicitado não existe, mudou de URL ou pertence a um registro que foi removido da plataforma.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Ir para o Início</span>
          </Link>

          <Link
            to="/empresas"
            className="px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 hover:bg-slate-50 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 font-bold text-sm inline-flex items-center gap-2 transition-colors"
          >
            <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Buscar Empresas</span>
          </Link>

          <Link
            to="/explorar"
            className="px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 hover:bg-slate-50 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 font-bold text-sm inline-flex items-center gap-2 transition-colors"
          >
            <Search className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            <span>Explorar Estados</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
