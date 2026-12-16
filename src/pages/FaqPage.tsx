import React, { useState } from "react";
import { HelpCircle, ChevronDown, ShieldCheck, Lock, Building2, UserCheck, AlertTriangle } from "lucide-react";
import { SEO } from "../components/SEO";

export const FaqPage: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const faqs = [
    {
      q: "O Empregômetro atribui notas por conta própria?",
      a: "Não. O Empregômetro é um portal independente voltado exclusivamente para trabalhadores. Todas as notas, médias salariais e relatos são gerados a partir das contribuições de profissionais reais que passaram pelas empresas.",
      icon: Building2,
    },
    {
      q: "Empresas podem criar contas, responder avaliações ou conversar com usuários?",
      a: "Não. Por política estrita de independência e proteção ao trabalhador, empresas e departamentos de RH NÃO possuem contas cadastradas, NÃO podem publicar respostas, NÃO têm acesso à identidade de avaliadores e NÃO podem pagar para alterar ou remover notas.",
      icon: ShieldCheck,
    },
    {
      q: "Minha identidade aparece ao publicar uma avaliação ou salário?",
      a: "Não. Seus dados cadastrais internos ficam isolados em coleção privada protegida por regras de segurança e em conformidade com a LGPD (Lei nº 13.709/2018). Publicamente exibimos apenas seu cargo, vínculo, regime/escala e iniciais mascaradas (ex.: 'J******').",
      icon: Lock,
    },
    {
      q: "Como o portal impede ofensas pessoais ou denúncias falsas?",
      a: "Todo conteúdo enviado passa por verificação automática contra exposição de CPF, telefone, e-mail, xingamentos e acusações nominais contra pessoas físicas (Arts. 138–140 do Código Penal). Relatos também podem ser denunciados pela comunidade e auditados pela equipe de moderação.",
      icon: UserCheck,
    },
    {
      q: "Qual o limite de avaliações para evitar manipulação de notas?",
      a: "Cada conta autenticada pode publicar no máximo 1 avaliação detalhada por empresa a cada 365 dias, preservando a autenticidade estatística do ranking em todo o território nacional.",
      icon: HelpCircle,
    },
    {
      q: "Como denunciar uma avaliação ofensiva ou com exposição de dados pessoais?",
      a: "Cada avaliação possui o botão 'Denunciar'. Usuários autenticados podem apontar xingamentos, citação nominal de colegas/gestores, spam ou conteúdo falso, encaminhando o relato diretamente para revisão da equipe de moderação.",
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 text-slate-900 dark:text-slate-100">
      <SEO
        title="Perguntas Frequentes (FAQ) e Regras - Empregômetro"
        description="Entenda como o Empregômetro protege o sigilo dos trabalhadores, garante independência frente às empresas e cumpre a legislação brasileira."
      />

      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300 text-sm font-bold">
          <HelpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>Transparência e Independência</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
          Perguntas Frequentes (FAQ)
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
          Saiba como protegemos a identidade de quem avalia, por que empresas não interferem nos relatos e quais regras garantem a qualidade do portal.
        </p>
      </div>

      <div className="space-y-3">
        {faqs.map((faq, idx) => {
          const isOpen = openIndex === idx;
          const Icon = faq.icon;
          return (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden shadow-xs transition-all"
            >
              <button
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="w-full p-5 sm:p-6 text-left flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="font-bold text-base text-slate-900 dark:text-slate-100">{faq.q}</span>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
                    isOpen ? "rotate-180 text-blue-700 dark:text-blue-400" : ""
                  }`}
                />
              </button>

              {isOpen && (
                <div className="px-5 sm:px-6 pb-6 pt-3 text-base text-slate-700 dark:text-slate-200 leading-relaxed border-t border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60">
                  {faq.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
