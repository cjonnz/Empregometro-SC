# Fase 1 — Auditoria Técnica do Empregômetro para Expansão Joinville–SC

## 1. Visão Geral da Arquitetura Existente

- **Frontend**: React + TypeScript + Vite (`src/`), roteamento com `react-router-dom`, estilização em Tailwind CSS (`src/index.css`), gráficos com `recharts`, busca geográfica com Leaflet e geocodificação/distância em `src/lib/geolocation.ts`.
- **Backend & Persistência**: Firebase Authentication + Cloud Firestore (`neural-helix-8rwfn`, banco `ai-studio-empregmetro-29db19ca-a5be-4e8a-8f3a-2cc8294ddb57`), protegido por `firestore.rules` (regras granulares com validação estrita `hasOnly([...])`) e `server.ts` (rotas Express `/api/*` e `server/seed.ts`).
- **Identidade Visual Preservada**: Tokens de cor atuais em `src/index.css` (`--color-*`, tema claro/escuro), componentes existentes (`CompanyCard`, `ReviewCard`, `Header`, `Footer`, `NewReviewModal`, `CompanyDossierTab`) mantidos sem reconstrução do zero.

## 2. Coleções do Firestore e Fluxo de Dados

| Coleção | Finalidade | Observações de Auditoria |
|---|---|---|
| `companies` | Cadastro principal de empresas | Possui `hasOnly` em `firestore.rules`; metadados extensos do dossiê Joinville são mesclados via `enrichCompanyWithJoinvilleDossier` (`src/data/joinvilleResearch.ts`) para manter documentos enxutos. |
| `cnpj_index` | Índice de unicidade por CNPJ | Impede duplicidade exata de CNPJ no cadastro manual. |
| `reviews` | Avaliações de trabalhadores | Possui `categoryRatings` com 6 chaves canônicas (`salario`, `beneficios`, `ambiente`, `lideranca`, `crescimento`, `seguranca`), `unratedPillars`, `isVip`, `vipLabel`, `reportedCompensation`, `employmentPeriod`. Requer suporte explícito a `isSimulated`, `excludedFromMetrics`, `simulationNotice`, `reliabilityGrade`, `sourceLabel`, `sourceUrl` e `extendedRatings`. |
| `review_replies` | Respostas e comentários em avaliações | Thread de discussão vinculada a `reviewId` e `companyId`. |
| `review_locks` | Trava de cooldown anual por usuário/empresa | Garante uma avaliação real por usuário a cada 365 dias por empresa. |
| `salaries` | Relatos salariais da comunidade | Ligado a `companyId`; precisa conviver de forma separada com `researchedSalaries` (fontes públicas B/A). |
| `interviews` | Relatos de processos seletivos | Dificuldade, etapas, perguntas e oferta. |
| `reports` | Denúncias de conteúdo para moderação | Auditado no painel `/admin`. |
| `users/*/public|private|audit_logs` | Perfil público, dados privados LGPD e trilha de auditoria | Conformidade LGPD e pontuação de contribuidor (`src/lib/contributorBadges.ts`). |

## 3. Diagnóstico do Catálogo e Lacunas Frente ao Projeto de Expansão

1. **Catálogo Atual**: 24 empresas reais verificadas de Joinville (`comp-12` Whirlpool, `comp-13` Tupy, `comp-14` Cristal Master e 21 empresas de `ADDITIONAL_JOINVILLE_COMPANIES`), com 11 registros fictícios antigos (`comp-1` a `comp-11`) removidos em `REMOVED_FICTIONAL_COMPANY_IDS`.
2. **Empresas Faltantes da Lista Prioritária (Seções 4 e 6)**:
   - Indústria: `INCASA`, `Plasbohn`, `Danica`, `Magna Cosma` (verificar se Joinville ou Araquari), `Buschle & Lepper`, `Lepper`, `Viqua`, `Tecnofibras`, `General Motors` (verificar planta local), ferramentaria/usinagem, injeção plástica, fundição, automação e manutenção industrial.
   - Tecnologia: `Neogrid`, `SoftExpert`, `ProJuris`, `Selbetti`, `Pollux Automation`, `Mercos` / `Meus Pedidos` (verificar relação de marca), `Coderockr`, `Blackdever` (validar existência real; excluir se inexistente), `BMA Sistemas`.
   - Construção, Saúde, Varejo, Logística & Região: `Rôgga`, hospitais, supermercados/varejo, transportadoras/operadores logísticos locais e unidades vizinhas (ex.: Araquari) em categoria territorial separada (**Região de Joinville**).
3. **Logotipos e Verificação Visual**: Necessário verificar e padronizar URLs legítimas de logotipo/ícone ou fallback limpo por empresa sem quebrar imagens em `CompanyCard`, `CompanyDetailPage` e `CompareCompaniesPage`.
4. **Riscos de Vazamento de Conteúdo Simulado Identificados**:
   - `computeCompanyMetrics` (`src/lib/companyMetrics.ts`) deve filtrar `isSimulated !== true` na raiz de qualquer cálculo.
   - `analyzeCompanyTextSentiment` (`src/lib/sentimentAnalysis.ts`) e `buildContributorIndex` (`src/lib/contributorBadges.ts`) hoje iteram sobre todas as avaliações recebidas; ambos precisam ignorar `r.isSimulated === true`.
   - `AdminMarketTrendsWidget` (`src/components/admin/AdminMarketTrendsWidget.tsx`) deve contabilizar apenas avaliações reais na série histórica.
   - `CompanyDetailPage` precisa separar explicitamente `realReviews` de `simulatedReviews` em gráficos, distribuição de estrelas, termômetro de sentimento, filtros de comentários (`Todas`, `Avaliações reais`, `Relatos simulados`, `Positivas`, `Negativas`, `Mais recentes`, `Mais antigas`) e contadores de volume de dados.
5. **Comparador, Critérios e Filtros Faltantes**:
   - Upgrade de 6 para **13 critérios padronizados** (0 a 5, com `"Não sei avaliar" / "Não se aplica"` sem converter ausência em nota zero).
   - Comparação histórica interativa **2016–2026** com comparação direta entre **dois anos** sem interpolação.
   - Upgrade do comparador (`CompareCompaniesPage.tsx`) de 2 empresas para **2 a 5 empresas**, incluindo comparação salarial **exclusivamente por cargo equivalente** e matriz de benefícios (PPR/PLR, Alimentação, Transporte, Plano de Saúde).
   - Separação explícita **Joinville (SC)** vs **Região de Joinville** em `/empresas`, `/explorar` e `/admin`.
   - Ampliação dos filtros e indicadores de coleta no `/admin` (Seção 18).

## 4. Garantias de Compatibilidade

- Todos os documentos existentes de `comp-12`, `comp-13`, `comp-14` e das demais 21 empresas, bem como todas as avaliações reais (incluindo `rev-whirlpool-vip-1`), permanecem intactos.
- Nenhuma tabela ou coleção é substituída; novos campos opcionais são adicionados com retrocompatibilidade e validados em `firestore.rules`.
