import React from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "../context/LanguageContext";
import { ShieldCheck, Lock, FileText, HelpCircle } from "lucide-react";
import { Logo } from "./Logo";

interface FooterProps {
  onOpenLegalModal: (tab: "privacy" | "terms" | "conduct") => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenLegalModal }) => {
  const { t } = useLanguage();

  const scrollTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-slate-200 dark:border-slate-800">
          {/* Brand Column */}
          <div className="space-y-4">
            <Link to="/" onClick={scrollTop} className="block text-left cursor-pointer">
              <Logo className="h-9 w-auto" idPrefix="ftr" />
            </Link>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Transparência nas relações de trabalho em todo o Brasil. Avaliações anônimas de profissionais sobre cultura, remuneração, escalas e gestão.
            </p>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-lg">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Independência editorial &amp; LGPD</span>
            </div>
          </div>

          {/* Navigation Column */}
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 uppercase tracking-wider mb-4">
              Navegação Nacional
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              <li>
                <Link to="/" onClick={scrollTop} className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                  Início
                </Link>
              </li>
              <li>
                <Link to="/empresas" onClick={scrollTop} className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                  Empresas nos 26 Estados e DF
                </Link>
              </li>
              <li>
                <Link to="/salarios" onClick={scrollTop} className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                  Pesquisa de Salários (CLT / PJ)
                </Link>
              </li>
              <li>
                <Link to="/entrevistas" onClick={scrollTop} className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                  Entrevistas e Processos Seletivos
                </Link>
              </li>
              <li>
                <Link to="/comparar" onClick={scrollTop} className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                  Comparador de Empresas
                </Link>
              </li>
              <li>
                <Link to="/explorar" onClick={scrollTop} className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                  Explorar por Estado e Município
                </Link>
              </li>
              <li>
                <Link to="/faq" onClick={scrollTop} className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                  FAQ &amp; Regras de Moderação
                </Link>
              </li>
              <li>
                <Link to="/sobre" onClick={scrollTop} className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                  Sobre &amp; Metodologia
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal Column */}
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 uppercase tracking-wider mb-4">
              Privacidade &amp; Regras
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegalModal("privacy")}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Lock className="w-4 h-4 text-slate-400" />
                  <span>{t("privacyPolicy")}</span>
                </button>
              </li>
              <li>
                <Link
                  to="/privacidade"
                  onClick={scrollTop}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-2"
                >
                  <Lock className="w-4 h-4 text-slate-400" />
                  <span>Privacidade &amp; Cookies (Página)</span>
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegalModal("terms")}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-slate-400" />
                  <span>{t("termsOfUse")}</span>
                </button>
              </li>
              <li>
                <Link
                  to="/termos"
                  onClick={scrollTop}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-2"
                >
                  <FileText className="w-4 h-4 text-slate-400" />
                  <span>Termos Completos (Página)</span>
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegalModal("conduct")}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-slate-400" />
                  <span>{t("conductCode")}</span>
                </button>
              </li>
              <li>
                <Link
                  to="/faq"
                  onClick={scrollTop}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-2"
                >
                  <HelpCircle className="w-4 h-4 text-slate-400" />
                  <span>Regras &amp; Moderação</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Institutional Contact */}
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 uppercase tracking-wider mb-4">
              Contato Institucional
            </h3>
            <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <p className="dark:text-slate-300">
                As empresas listadas não possuem contas, painéis internos ou contato direto com os autores dos relatos.
              </p>
              <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                <ShieldCheck className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
                <span>Canal institucional direto na plataforma</span>
              </div>
              <Link
                to="/contato"
                onClick={scrollTop}
                className="block w-full text-center py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 font-bold text-sm transition-colors"
              >
                Contato &amp; Independência
              </Link>
            </div>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500 dark:text-slate-400">
          <p className="dark:text-slate-400">
            © {new Date().getFullYear()} Empregômetro — {t("rightsReserved")}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center sm:text-right max-w-xl">
            Os relatos publicados refletem exclusivamente a opinião individual dos trabalhadores. Conformidade com a LGPD (Lei nº 13.709/2018).
          </p>
        </div>
      </div>
    </footer>
  );
};
