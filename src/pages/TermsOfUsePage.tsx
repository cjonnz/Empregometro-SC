import React from "react";
import { Link } from "react-router-dom";
import { SEO } from "../components/SEO";
import {
  FileText,
  ShieldAlert,
  Building2,
  Scale,
  CheckCircle2,
  HelpCircle,
} from "lucide-react";

export const TermsOfUsePage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 text-slate-900 dark:text-slate-100">
      <SEO
        title="Termos de Uso & Código de Conduta | Empregômetro"
        description="Termos de Uso, código de conduta editorial, independência corporativa e regras de moderação comunitária do Empregômetro."
      />

      <header className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-extrabold uppercase tracking-wider">
          <FileText className="w-3.5 h-3.5" />
          <span>Regras da Comunidade &amp; Governança</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
          Termos de Uso e Código de Conduta
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          Ao navegar ou contribuir no <strong>Empregômetro</strong>, você concorda com as diretrizes que garantem a seriedade dos relatos, a proteção jurídica dos autores e a independência integral da plataforma.
        </p>
      </header>

      <div className="space-y-6">
        <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Scale className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>1. Caráter Opinativo e Limite de Responsabilidade</span>
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Avaliações, salários e relatos de entrevistas expressam experiências individuais de trabalhadores atuais ou ex-colaboradores sobre rotinas de trabalho no Brasil. Médias externas oriundas de fontes públicas são sempre rotuladas separadamente das avaliações internas da comunidade.
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Para proteção legal dos participantes (Art. 5º da Constituição Federal e Arts. 138 a 140 do Código Penal), todo relato deve focar em condições operacionais, ambiente, gestão, remuneração e processos — nunca em ataques pessoais.
          </p>
        </section>

        <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>2. Condutas Estritamente Proibidas</span>
          </h2>
          <ul className="list-disc pl-5 space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <li>
              <strong>Exposição nominal ou dados pessoais (PII):</strong> citar nomes completos, apelidos identificáveis, CPF, RG, telefones, endereços residenciais ou e-mails de colegas, líderes ou clientes.
            </li>
            <li>
              <strong>Ofensas, assédio ou imputação criminal sem sentença:</strong> proferir xingamentos, discurso discriminatório ou acusações criminais contra indivíduos determinados.
            </li>
            <li>
              <strong>Sigilo comercial e industrial:</strong> divulgar senhas, dados bancários de terceiros, fórmulas industriais ou segredos técnicos protegidos por lei.
            </li>
            <li>
              <strong>Manipulação artificial:</strong> criar múltiplas contas, enviar spam automatizado ou coordenar avaliações para inflar ou sabotar notas de uma empresa.
            </li>
          </ul>
        </section>

        <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>3. Ausência de Cadastros Corporativos e Planos Pagos</span>
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            O Empregômetro não vende planos empresariais, não oferece contas corporativas, não permite que empresas respondam ou pressionem autores e não remove críticas legítimas mediante pagamento.
          </p>
        </section>

        <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-3">
          <h2 className="text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>4. Moderação e Sinalização pela Comunidade</span>
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Qualquer pessoa pode reportar um conteúdo que viole estas diretrizes clicando no botão <strong>Denunciar</strong> na própria avaliação. As sinalizações seguem para análise editorial com histórico auditável.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to="/privacidade"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors"
            >
              <span>Ver Política de Privacidade LGPD</span>
            </Link>
            <Link
              to="/faq"
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-bold inline-flex items-center gap-2 transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
              <span>Perguntas Frequentes (FAQ)</span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
};
