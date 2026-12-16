import React from "react";
import { User } from "../../types";
import { Shield, AlertTriangle, Trash2 } from "lucide-react";

interface LgpdPrivacySectionProps {
  currentUser: User;
  consents: {
    essential: boolean;
    analytics: boolean;
    benchmarkSharing: boolean;
    marketing: boolean;
  };
  onConsentToggle: (key: "essential" | "analytics" | "benchmarkSharing" | "marketing") => void;
  onOpenDeleteAccountModal: () => void;
}

export const LgpdPrivacySection: React.FC<LgpdPrivacySectionProps> = ({
  currentUser,
  consents,
  onConsentToggle,
  onOpenDeleteAccountModal,
}) => {
  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-700 dark:text-blue-400 shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-black text-xl text-slate-900 dark:text-slate-50">
              Gestão de Consentimentos (Art. 8º da LGPD)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Versão {currentUser.lgpdConsentVersion} • Atualizado em{" "}
              {new Date(currentUser.lgpdConsentDate).toLocaleDateString("pt-BR")}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-4">
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                Processamento Essencial e Isolamento de Identidade
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                Necessário para autenticar sua conta e manter seus dados pessoais separados das publicações anônimas.
              </p>
            </div>
            <span className="px-3 py-1 rounded-md text-xs font-bold bg-blue-100 dark:bg-blue-950/70 text-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800 shrink-0">
              Obrigatório
            </span>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-4">
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                Estatísticas Agregadas de Salários
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                Permite que seus dados salariais componham médias de mercado de forma desidentificada.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onConsentToggle("benchmarkSharing")}
              aria-label="Alternar consentimento de médias salariais"
              className={`w-12 h-6 rounded-full transition-colors relative p-0.5 shrink-0 cursor-pointer ${
                consents.benchmarkSharing ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  consents.benchmarkSharing ? "translate-x-6" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-4">
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                Métricas Técnicas de Usabilidade
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                Auxilia a identificar falhas de carregamento e melhorar a acessibilidade da plataforma.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onConsentToggle("analytics")}
              aria-label="Alternar consentimento de usabilidade"
              className={`w-12 h-6 rounded-full transition-colors relative p-0.5 shrink-0 cursor-pointer ${
                consents.analytics ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  consents.analytics ? "translate-x-6" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-4">
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                Comunicações Institucionais e Resumos por E-mail (Opcional)
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                Autoriza o recebimento eventual de atualizações sobre transparência salarial e notas da plataforma. Pode ser revogado a qualquer instante.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onConsentToggle("marketing")}
              aria-label="Alternar consentimento de comunicações institucionais"
              className={`w-12 h-6 rounded-full transition-colors relative p-0.5 shrink-0 cursor-pointer ${
                consents.marketing ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  consents.marketing ? "translate-x-6" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      <div className="bg-rose-50 dark:bg-rose-950/40 rounded-3xl border border-rose-200 dark:border-rose-800 p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-6 h-6 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="font-black text-lg text-rose-950 dark:text-rose-200">
              Eliminação Definitiva de Conta e Dados Pessoais (Art. 18, VI LGPD)
            </h2>
            <p className="text-sm text-rose-900 dark:text-rose-300 leading-relaxed">
              Ao confirmar a exclusão definitiva, seu cadastro privado, perfil público, trilha de auditoria e autenticação serão apagados permanentemente.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenDeleteAccountModal}
          className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          <span>Excluir Minha Conta Permanentemente</span>
        </button>
      </div>
    </div>
  );
};
