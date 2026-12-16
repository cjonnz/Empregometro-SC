import React from "react";
import { Link } from "react-router-dom";
import { SEO } from "../components/SEO";
import {
  ShieldCheck,
  Lock,
  Cookie,
  UserCheck,
  FileText,
  ExternalLink,
  Scale,
} from "lucide-react";

export const PrivacyPolicyPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 text-slate-900 dark:text-slate-100">
      <SEO
        title="Política de Privacidade LGPD | Empregômetro"
        description="Política de Privacidade, proteção ao anonimato trabalhista, gestão de consentimento LGPD e transparência sobre cookies e publicidade no Empregômetro."
      />

      <header className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
          <Lock className="w-3.5 h-3.5" />
          <span>Conformidade LGPD · Lei nº 13.709/2018</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
          Política de Privacidade e Cookies
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          Esta política explica como o <strong>Empregômetro</strong> protege o anonimato de quem avalia, quais dados são estritamente necessários para operação segura e como você controla privacidade, exportação de dados e preferências de cookies.
        </p>
      </header>

      <div className="space-y-6">
        <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>1. Isolamento de Identidade e Anonimato Público</span>
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Dados pessoais de conta (nome de autenticação, e-mail verificado e histórico técnico de auditoria) permanecem em armazenamento privado e nunca são exibidos em avaliações, salários, entrevistas ou páginas públicas de empresas.
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Nos relatos publicados, o público visualiza apenas o primeiro caractere mascarado (ex.:{" "}
            <span className="font-mono font-bold text-blue-700 dark:text-blue-400">A***</span>), cargo, setor, vínculo contratual, turno e avaliação nos 6 pilares de trabalho. Empresas listadas não têm acesso à identidade de nenhum participante.
          </p>
        </section>

        <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Cookie className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>2. Cookies Essenciais, Segurança e Publicidade (Google AdSense)</span>
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Utilizamos armazenamento local e cookies estritamente necessários para manter sua sessão autenticada, lembrar sua preferência de tema visual, idioma e registrar sua ciência sobre este aviso de privacidade.
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Para sustentar os custos operacionais da plataforma sem cobrar taxas nem vender planos a empresas, podemos exibir blocos publicitários via{" "}
            <strong>Google AdSense</strong>. Quando ativos, o Google e parceiros de publicidade podem usar cookies ou identificadores de navegador para exibir anúncios com base em visitas anteriores a este ou a outros sites.
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
            <li>
              Você pode desativar anúncios personalizados a qualquer momento nas{" "}
              <a
                href="https://adssettings.google.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Configurações de Anúncios do Google</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              .
            </li>
            <li>
              Saiba como o Google utiliza dados quando você acessa sites parceiros na{" "}
              <a
                href="https://policies.google.com/technologies/partner-sites"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Política de Parceiros do Google</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              .
            </li>
            <li>
              Usuários autenticados também podem revisar seus consentimentos granulares diretamente na seção de privacidade em <strong>Meu Perfil</strong>.
            </li>
          </ul>
        </section>

        <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="text-lg font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Scale className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>3. Direitos do Titular (Art. 18 da LGPD)</span>
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Em cumprimento à Lei Geral de Proteção de Dados (Lei nº 13.709/2018), todo usuário autenticado pode exercer de forma autônoma e imediata os seguintes direitos no painel <strong>Meu Perfil</strong>:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
            <li>Confirmação da existência de tratamento e visualização integral dos registros vinculados à conta;</li>
            <li>Exportação estruturada em formato JSON de perfil, consentimentos, avaliações, salários e entrevistas;</li>
            <li>Revogação de consentimentos opcionais e exclusão definitiva da conta e de todas as contribuições associadas.</li>
          </ul>
        </section>

        <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-3">
          <h2 className="text-base font-black text-slate-900 dark:text-slate-100">
            4. Canal Institucional e Documentos Relacionados
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Operamos por canal institucional direto na plataforma, sem intermediários comerciais. Consulte também os Termos de Uso, nossa metodologia editorial e as opções de contato:
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to="/perfil"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors"
            >
              <UserCheck className="w-4 h-4" />
              <span>Gerenciar em Meu Perfil</span>
            </Link>
            <Link
              to="/termos"
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-bold inline-flex items-center gap-2 transition-colors"
            >
              <FileText className="w-4 h-4" />
              <span>Ler Termos de Uso</span>
            </Link>
            <Link
              to="/contato"
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-bold inline-flex items-center gap-2 transition-colors"
            >
              <span>Contato &amp; Independência</span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
};
