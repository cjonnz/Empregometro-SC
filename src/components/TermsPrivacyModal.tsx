import React, { useEffect } from "react";
import { X, ShieldCheck, Lock, FileText, Building2, Mail } from "lucide-react";

interface TermsPrivacyModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: "privacy" | "terms" | "conduct";
}

export const TermsPrivacyModal: React.FC<TermsPrivacyModalProps> = ({ isOpen, onClose, initialTab }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-6 overflow-hidden max-h-[88vh] flex flex-col text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 id="terms-modal-title" className="font-extrabold text-lg text-slate-900 dark:text-slate-50">
                Termos de Uso &amp; Política de Privacidade LGPD
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                Empregômetro Brasil — Segurança Jurídica e Proteção ao Trabalhador
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Termos e Privacidade"
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Scrollable */}
        <div className="flex-1 overflow-y-auto py-5 space-y-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed pr-1">
          <section className={`space-y-2 p-3 rounded-xl transition-colors ${initialTab === "privacy" ? "bg-blue-50/70 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800" : ""}`}>
            <h4 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              1. Anonimato e Proteção de Dados (LGPD — Lei nº 13.709/2018)
            </h4>
            <p>
              O Empregômetro mantém a identidade dos trabalhadores estritamente isolada dos relatos públicos. Nome civil, e-mail de autenticação e registros de auditoria ficam em coleção privada acessível apenas ao próprio titular e à equipe de conformidade legal mediante requisição judicial válida.
            </p>
            <p>
              Os relatos exibidos ao público apresentam apenas o primeiro caractere mascarado (ex.:{" "}
              <span className="font-mono text-blue-700 dark:text-blue-400 font-semibold">R***</span>), cargo, vínculo, regime contratual e escala.
            </p>
          </section>

          <section className={`space-y-2 p-3 rounded-xl transition-colors ${initialTab === "conduct" ? "bg-blue-50/70 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800" : ""}`}>
            <h4 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              2. Regras de Conduta e Limites da Liberdade de Expressão
            </h4>
            <p>
              Para proteção jurídica dos autores e integridade da plataforma (Arts. 138 a 140 do Código Penal e Art. 5º da CF/88), não é permitido:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-300">
              <li>Citar nomes completos, apelidos identificáveis, CPF, telefone ou e-mail de gestores, colegas ou terceiros;</li>
              <li>Proferir ofensas pessoais, xingamentos ou acusações criminais sem comprovação judicial;</li>
              <li>Divulgar segredos industriais, dados de clientes ou informações protegidas por sigilo bancário/médico;</li>
              <li>Enviar múltiplos relatos artificiais ou campanhas coordenadas para manipular notas.</li>
            </ul>
          </section>

          <section className={`space-y-2 p-3 rounded-xl transition-colors ${initialTab === "terms" ? "bg-blue-50/70 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800" : ""}`}>
            <h4 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              3. Ausência de Cadastros Corporativos e Independência
            </h4>
            <p>
              O Empregômetro é um espaço independente voltado exclusivamente aos trabalhadores. Empresas listadas não possuem contas, painéis administrativos, acesso aos autores nem canal para responder ou interagir com os usuários da plataforma.
            </p>
          </section>

          <section className="space-y-2">
            <h4 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Mail className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              4. Moderação, Cookies de Publicidade e Direitos LGPD
            </h4>
            <p>
              Relatos que violem estas regras podem ser sinalizados diretamente pela comunidade através do botão <strong>Denunciar</strong> presente em cada avaliação, seguindo para análise da moderação.
            </p>
            <p>
              Para viabilizar a operação independente sem planos corporativos pagos, a plataforma pode exibir anúncios via Google AdSense, utilizando cookies de terceiros que podem ser gerenciados ou desativados nas{" "}
              <a
                href="https://adssettings.google.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
              >
                Configurações de Anúncios do Google
              </a>
              .
            </p>
            <p>
              Operações de acesso, exportação estruturada em JSON, gestão de consentimentos e eliminação definitiva da conta (Art. 18 da LGPD) estão disponíveis diretamente no painel <strong>Meu Perfil</strong>, via canal institucional direto na plataforma.
            </p>
          </section>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl font-bold bg-blue-600 hover:bg-blue-700 text-white text-sm transition-colors cursor-pointer"
          >
            Compreendi
          </button>
        </div>
      </div>
    </div>
  );
};
