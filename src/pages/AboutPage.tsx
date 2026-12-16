import React from "react";
import { Link } from "react-router-dom";
import { SEO } from "../components/SEO";
import {
  ShieldCheck,
  MapPin,
  BarChart3,
  Award,
  Building2,
  ArrowRight,
} from "lucide-react";

export const AboutPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 text-slate-900 dark:text-slate-100">
      <SEO
        title="Sobre o Empregômetro & Metodologia Editorial"
        description="Conheça a missão independente do Empregômetro, a metodologia dos 6 pilares de trabalho, a distinção entre médias internas e fontes públicas e a cobertura nos 27 estados."
      />

      <header className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-extrabold uppercase tracking-wider">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Missão &amp; Metodologia Aberta</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
          Sobre o Empregômetro
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          O <strong>Empregômetro</strong> é uma plataforma brasileira independente criada para dar voz aos trabalhadores e transformar experiências cotidianas em inteligência confiável sobre empresas, salários e processos seletivos.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 flex items-center justify-center">
            <BarChart3 className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-100">
            Metodologia dos 6 Pilares
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Cada avaliação detalha seis dimensões práticas da rotina trabalhista: <strong>Salário</strong>, <strong>Benefícios</strong>, <strong>Ambiente</strong>, <strong>Liderança</strong>, <strong>Crescimento</strong> e <strong>Segurança</strong>, além de turno, escala (5x2, 6x1, 12x36) e regime (CLT, PJ, estágio).
          </p>
        </section>

        <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
            <Award className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-100">
            Separação entre Notas Internas e Externas
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Nunca misturamos médias públicas externas com avaliações enviadas diretamente por usuários da plataforma. Empresas com base apenas cadastral ou referências externas recebem sinalização clara de origem e grau de confiabilidade documental (A–D).
          </p>
        </section>

        <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-400 flex items-center justify-center">
            <MapPin className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-100">
            Cobertura Territorial com Dados do IBGE
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            O diretório nacional organiza grupos econômicos, marcas, CNPJ e unidades operacionais utilizando códigos municipais e malhas territoriais oficiais do IBGE para os 26 estados, Distrito Federal e 5.570 municípios.
          </p>
        </section>

        <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-100">
            Sustentabilidade e Neutralidade Comercial
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            O projeto mantém independência editorial total: nenhuma empresa paga para aparecer bem avaliada, responder comentários ou remover relatos legítimos. Eventual publicidade exibida no site não interfere em rankings nem na moderação.
          </p>
        </section>
      </div>

      <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-black text-slate-900 dark:text-slate-100">
            Explore os dados do país inteiro
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Navegue pelo mapa territorial ou pesquise empresas, faixas salariais e entrevistas reais.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0">
          <Link
            to="/explorar"
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Explorar Mapa</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/empresas"
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Catálogo Nacional</span>
          </Link>
        </div>
      </section>
    </div>
  );
};
