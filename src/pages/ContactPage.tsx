import React from "react";
import { Link } from "react-router-dom";
import { SEO } from "../components/SEO";
import {
  Mail,
  ShieldCheck,
  Lock,
  AlertTriangle,
  HelpCircle,
  UserCheck,
} from "lucide-react";

export const ContactPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 text-slate-900 dark:text-slate-100">
      <SEO
        title="Contato Institucional & Independência - Empregômetro"
        description="Informações de contato institucional, independência editorial, denúncia comunitária e controles de privacidade LGPD do Empregômetro."
      />

      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300 text-sm font-bold">
          <Mail className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>Contato Institucional</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
          Contato &amp; Independência Editorial
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
          O Empregômetro é uma plataforma independente dedicada exclusivamente à transparência das relações de trabalho no Brasil.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 space-y-3 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="font-black text-lg text-slate-900 dark:text-slate-100">Atendimento &amp; Governança</h2>
          <p className="text-base font-bold text-slate-900 dark:text-slate-100">
            Canal institucional direto na plataforma
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Solicitações de revisão, sinalização de conteúdo irregular e controles de privacidade operam diretamente dentro do aplicativo pelo botão <strong>Denunciar</strong> e pelas ferramentas LGPD em <strong>Meu Perfil</strong>.
          </p>
        </div>

        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 space-y-3 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="font-black text-lg text-slate-900 dark:text-slate-100">Independência Editorial</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            As empresas listadas não possuem contas, painéis administrativos, direito de resposta ou planos comerciais para alterar, ocultar ou excluir avaliações legítimas de trabalhadores.
          </p>
        </div>

        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 space-y-3 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h2 className="font-black text-lg text-slate-900 dark:text-slate-100">Denúncias de Conteúdo</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Avaliações que contenham xingamentos, citação nominal de pessoas físicas, dados pessoais expostos ou spam devem ser sinalizadas pelo botão <strong>Denunciar</strong> diretamente na própria avaliação para análise da moderação.
          </p>
        </div>

        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 space-y-3 shadow-xs">
          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="font-black text-lg text-slate-900 dark:text-slate-100">Seus Dados e Privacidade (LGPD)</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Titulares autenticados podem gerenciar consentimentos, exportar todos os seus dados em JSON e excluir conta e contribuições diretamente no painel pessoal.
          </p>
          <div className="pt-1 flex flex-wrap gap-3">
            <Link
              to="/perfil"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-700 dark:text-blue-400 hover:underline"
            >
              <UserCheck className="w-4 h-4" />
              <span>Abrir Meu Perfil</span>
            </Link>
            <Link
              to="/faq"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-300 hover:underline"
            >
              <HelpCircle className="w-4 h-4" />
              <span>Ler FAQ &amp; Regras</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
