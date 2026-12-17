export type UFState =
  | "AC" | "AL" | "AP" | "AM" | "BA" | "CE" | "DF" | "ES" | "GO"
  | "MA" | "MT" | "MS" | "MG" | "PA" | "PB" | "PR" | "PE" | "PI"
  | "RJ" | "RN" | "RS" | "RO" | "RR" | "SC" | "SP" | "SE" | "TO";

export type BrazilRegion = "Norte" | "Nordeste" | "Centro-Oeste" | "Sudeste" | "Sul";

export type CompanySegment =
  | "Tecnologia"
  | "Financeiro"
  | "Logística"
  | "Varejo & E-Commerce"
  | "Saúde"
  | "Indústria & Energia"
  | "Serviços"
  | "Educação"
  | "Agronegócio"
  | "Construção & Engenharia";

export type ContractType =
  | "CLT"
  | "PJ"
  | "Estágio"
  | "Jovem Aprendiz"
  | "Temporário"
  | "Cooperado";

export type WorkScheduleType =
  | "5x2"
  | "6x1"
  | "12x36"
  | "4x3"
  | "Flexível";

export type WorkShiftType =
  | "Diurno / Comercial"
  | "1º Turno (Manhã)"
  | "2º Turno (Tarde)"
  | "3º Turno (Noite)"
  | "Revezamento"
  | "Flexível";

export type CoreCriterionKey =
  | "salario"
  | "beneficios"
  | "ambiente"
  | "lideranca"
  | "crescimento"
  | "seguranca";

export type ExtendedCriterionKey =
  | "gestaoOrganizacao"
  | "reconhecimento"
  | "estruturaEquipamentos"
  | "equilibrioVida"
  | "treinamento"
  | "comunicacaoInterna"
  | "estabilidade";

export type AllCriterionKey = CoreCriterionKey | ExtendedCriterionKey;

export type ReliabilityGrade = "A" | "B" | "C" | "D";

export type RegionScope = "joinville" | "regiao_de_joinville" | "nacional";

export interface CategoryRatings {
  salario: number;
  beneficios: number;
  ambiente: number;
  lideranca: number;
  crescimento: number;
  seguranca: number;
  qualidadeVida?: number;
}

export interface RatingHistoryPoint {
  year: string;
  rating: number;
}

export interface CompanyCoordinates {
  lat: number;
  lng: number;
  precision: "unidade" | "bairro" | "municipio";
}

export interface CompanyUnit {
  id: string;
  name: string;
  unitType:
    | "Matriz"
    | "Filial"
    | "Unidade Fabril"
    | "Centro de Distribuição"
    | "Escritório"
    | "Operação Local";
  cnpj?: string | null;
  address: string;
  neighborhood?: string;
  city: string;
  state: UFState;
  status?: string;
}

export interface ExternalBenchmark {
  source: "Indeed" | "Glassdoor" | "InfoJobs" | "GPTW";
  rating: number | null;
  scaleMax: 5;
  reviewCountLabel?: string | null;
  referencePeriod?: string | null;
  profileScope: string;
  summary: string;
  sourceUrl?: string | null;
}

export interface ResearchedSalaryItem {
  role: string;
  level?: string;
  monthlySalary?: number | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  periodLabel?: string;
  salaryType?: "salario_fixo" | "faixa_salarial" | "salario_hora" | "remuneracao_variavel" | "bolsa";
  salaryPeriod?: "mensal" | "hora" | "anual";
  city?: string;
  unit?: string;
  referenceYear?: string;
  sampleCount?: number | null;
  reliabilityGrade?: ReliabilityGrade;
  isOfficial?: boolean;
  sourceName: string;
  sourceUrl?: string | null;
  notes?: string;
}

export interface CorporateBenefitItem {
  name: string;
  category:
    | "Alimentação"
    | "Saúde"
    | "Transporte"
    | "Financeiro / PLR"
    | "Educação & Bem-estar"
    | "Família & Outros";
  status: "confirmado" | "mencionado_em_relatos" | "nao_localizado";
  details?: string;
  sourceName: string;
  isOfficial?: boolean;
  isFreeOrDiscounted?: "gratuito" | "desconto_folha" | "coparticipacao" | "nao_informado";
  deductionAmount?: string;
  eligibility?: string;
  referenceYear?: string;
  reliabilityGrade?: ReliabilityGrade;
}

export interface InternalPerkItem {
  name: string;
  status: "confirmado" | "mencionado_em_relatos";
  details: string;
  sourceName: string;
}

export type LegalClassification =
  | "termo_de_ajuste_tac"
  | "condenacao_1_instancia_passivel_recurso"
  | "condenacao_coletiva_publica"
  | "acao_civil_publica"
  | "investigacao_ou_sem_registro";

export interface LaborProceedingItem {
  id: string;
  organOrCourt: string;
  processType: string;
  scope: string;
  statusClassification: LegalClassification;
  summary: string;
  referenceYear?: string;
  sourceName: string;
  sourceUrl?: string | null;
}

export interface HistoricalPeriodRecord {
  period: "2016-2018" | "2019-2021" | "2022-2024" | "2025-2026";
  availability: "disponivel" | "parcial" | "sem_registros_publicos";
  summary: string;
}

export interface PublicSourceRecord {
  id: string;
  title: string;
  category:
    | "registro_oficial"
    | "avaliacoes"
    | "salarios"
    | "juridico"
    | "indicador_municipal"
    | "institucional";
  reliabilityGrade: ReliabilityGrade;
  url?: string | null;
  referencePeriod?: string;
}

export interface RelatedProfileNotice {
  relatedCompanyId?: string;
  relatedName: string;
  reason: string;
  note: string;
}

export interface SocialMentionItem {
  id: string;
  source: "Reddit" | "Reclame AQUI" | "Portais & Notícias" | "LinkedIn" | "Google Avaliações";
  topic: string;
  summary: string;
  sentimentLabel: "positivo" | "misto" | "negativo" | "informativo";
  referencePeriod: string;
  sourceUrl?: string | null;
}

export interface HistoricalMilestoneItem {
  year: string;
  title: string;
  summary: string;
  sourceName: string;
  reliabilityGrade: ReliabilityGrade;
}

export interface DataCollectionJobMeta {
  stage:
    | "mapeamento_inicial"
    | "coleta_fontes"
    | "normalizacao"
    | "revisao_humana"
    | "concluido"
    | "lacuna_documental";
  lastCollectedAt: string;
  sourcesCheckedCount: number;
  errorsOrGaps?: string[];
  hasPublicReviews: boolean;
  hasSalaryData: boolean;
  hasBenefitsData: boolean;
}

export interface Company {
  id: string;
  name: string;
  slug: string;
  cnpj?: string;
  websiteUrl?: string;
  status?: "approved" | "pending" | "rejected";
  logoUrl?: string;
  badgeBgColor?: string;
  state: UFState;
  cityName: string;
  cityIbgeId?: string;
  segment: CompanySegment;
  description: string;
  verifiedStatus: boolean;
  overallRating: number;
  ratingsCount: number;
  recommendationPercentage: number;
  categoryRatings: CategoryRatings;
  ratingHistory: RatingHistoryPoint[];
  pros: string[];
  cons: string[];
  consolidatedSummary: string;
  featured?: boolean;
  mostSearched?: boolean;
  rejectionReason?: string;
  createdBy?: string;
  createdAt?: string;

  // Blueprint Master — Dossiê Corporativo, Geográfico e Documental (enriquecimento verificável)
  legalName?: string;
  previousNames?: string[];
  brands?: string[];
  cnae?: string;
  foundedYear?: string;
  companySize?: string;
  headcountEstimate?: string | null;
  economicGroup?: string | null;
  mainAddress?: string;
  neighborhood?: string;
  registrationStatus?: string;
  researchStatus?: "mapeada_com_evidencia" | "mapeada_parcial" | "lacuna_publica";
  coordinates?: CompanyCoordinates;
  units?: CompanyUnit[];
  externalBenchmarks?: ExternalBenchmark[];
  researchedSalaries?: ResearchedSalaryItem[];
  formalBenefits?: CorporateBenefitItem[];
  internalPerks?: InternalPerkItem[];
  laborProceedings?: LaborProceedingItem[];
  historicalCoverage?: HistoricalPeriodRecord[];
  publicSources?: PublicSourceRecord[];
  researchGaps?: string[];
  confidenceLevel?: "alto" | "medio" | "baixo";
  lastAuditDate?: string;
  regionScope?: RegionScope;
  possibleDuplicates?: RelatedProfileNotice[];
  socialMentions?: SocialMentionItem[];
  historicalMilestones?: HistoricalMilestoneItem[];
  collectionJob?: DataCollectionJobMeta;

  // Diretório Empresarial Nacional (arquitetura relacional — compatível com registros legados)
  businessGroupId?: string | null;
  commercialName?: string;
  operatingCountry?: string;
  economicSector?: string;
  economicSegments?: string[];
  economicSpecialty?: string;
  cnaes?: OfficialCnaeEntry[];
  verificationStatus?: VerificationStatus;
  sourceIds?: string[];
}

export interface ReviewFieldChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface ReviewEditRecord {
  editedAt: string;
  changes: ReviewFieldChange[];
}

export interface ReviewReply {
  id: string;
  reviewId: string;
  companyId: string;
  authorUid: string;
  userDisplayName: string;
  userRole?: string;
  employeeStatus?: "current" | "former";
  content: string;
  status: "approved" | "pending" | "rejected";
  createdAt: string;
}

export interface Review {
  id: string;
  companyId: string;
  companyName: string;
  establishmentId?: string;
  establishmentName?: string;
  userId: string;
  userRole: string;
  department: string;
  employeeStatus: "current" | "former";
  contractType: ContractType;
  workSchedule: WorkScheduleType;
  workShift: WorkShiftType;
  workYears: "< 1 ano" | "1 a 2 anos" | "3 a 5 anos" | "mais de 5 anos";
  experienceYear: number;
  generalRating: number;
  categoryRatings: {
    salario: number;
    beneficios: number;
    ambiente: number;
    lideranca: number;
    crescimento: number;
    seguranca: number;
  };
  title: string;
  pros: string;
  cons: string;
  prosOptOut?: boolean;
  consOptOut?: boolean;
  freeComment?: string;
  isEdited?: boolean;
  editedAt?: string;
  editHistory?: ReviewEditRecord[];
  helpfulCount: number;
  unhelpfulCount: number;
  reportsCount: number;
  status: "approved" | "pending" | "flagged" | "rejected";
  rejectionReason?: string;
  originInterviewId?: string;
  submissionMode?: ContributionInputMode;
  isVip?: boolean;
  vipLabel?: string;
  workShiftDetail?: string;
  employmentPeriod?: {
    admissionLabel: string;
    terminationLabel: string;
  };
  unratedPillars?: Array<AllCriterionKey>;
  extendedRatings?: Partial<Record<ExtendedCriterionKey, number>>;
  isSimulated?: boolean;
  excludedFromMetrics?: boolean;
  simulationNotice?: string;
  reliabilityGrade?: ReliabilityGrade;
  sourceLabel?: string;
  sourceUrl?: string | null;
  reportedCompensation?: {
    periodLabel?: string;
    hourlyRateLabel?: string;
    monthlyApproxLabel?: string;
    attendanceBonusLabel?: string;
    deductions: string[];
    optionalBenefits?: string[];
    disclaimer: string;
  };
  createdAt: string;
  userDisplayName: string;
  userPublicAvatar?: string;
}

export type ReputationTier = "Bronze" | "Prata" | "Ouro" | "Embaixador";

export interface GranularConsents {
  essential: boolean;
  analytics: boolean;
  benchmarkSharing: boolean;
  marketing: boolean;
}

export interface SecurityAuditLog {
  id: string;
  userId: string;
  event:
    | "LOGIN_SUCCESS"
    | "LOGOUT"
    | "REGISTER"
    | "DATA_EXPORTED"
    | "CONSENT_UPDATED"
    | "DATA_DELETED"
    | "ACCOUNT_UPDATED"
    | "REVIEW_SUBMITTED"
    | "REVIEW_UPDATED"
    | "REVIEW_DELETED"
    | "REVIEW_REPLY_SUBMITTED"
    | "REVIEW_REPLY_DELETED"
    | "SALARY_SUBMITTED"
    | "SALARY_UPDATED"
    | "SALARY_DELETED"
    | "INTERVIEW_SUBMITTED"
    | "INTERVIEW_UPDATED"
    | "INTERVIEW_DELETED"
    | "USER_SUSPENDED"
    | "USER_RESTORED";
  description: string;
  timestamp: string;
  severity: "info" | "warning" | "critical";
}

export interface AdminAuditLog {
  id: string;
  actorUid: string;
  action: string;
  entityType: string;
  entityId: string;
  timestamp: string;
  result: "success" | "failure" | "denied";
  metadata?: Record<string, string | number | boolean>;
}

export type ServerUserRole = "admin" | "collaborator";
export type ServerAccountStatus = "active" | "suspended" | "disabled";

export interface User {
  id: string;
  realName: string;
  internalEmail: string;
  role: "user" | "admin";
  reputationPoints: number;
  reputationTier: ReputationTier;
  avatarUrl?: string;
  reviewsCount: number;
  helpfulVotesReceived: number;
  isSuspended: boolean;
  suspensionReason?: string;
  suspendedAt?: string;
  suspendedBy?: string;
  createdAt: string;
  jobTitle?: string;
  locationCity?: string;
  locationState?: UFState;
  isEmailVerified: boolean;
  lgpdConsentVersion: string;
  lgpdConsentDate: string;
  granularConsents: GranularConsents;
}

export interface AdminUserRecord {
  uid: string;
  realName: string;
  internalEmail: string;
  jobTitle?: string;
  locationCity?: string;
  locationState?: string;
  lgpdConsentVersion?: string;
  isSuspended: boolean;
  suspensionReason?: string;
  suspendedAt?: string;
  suspendedBy?: string;
  createdAt: string;
}

export interface Report {
  id: string;
  reviewId: string;
  reviewTitle: string;
  companyName: string;
  reporterUserId: string;
  reason: "Xingamentos/Ofensa" | "Nome de funcionário citado" | "Conteúdo Falso" | "Spam" | "Outro";
  description: string;
  status: "pending" | "resolved" | "dismissed";
  createdAt: string;
}

export interface AdminRoleRecord {
  uid: string;
  email: string;
  grantedAt: string;
  grantedBy?: string;
  isBootstrap?: boolean;
}

export interface PlatformStats {
  totalCompanies: number;
  evaluatedCompanies: number;
  totalCities: number;
  municipalitiesWithCompanies: number;
  municipalitiesWithApprovedReviews: number;
  totalMunicipalitiesBrazil: number;
  totalReviews: number;
  totalStates: number;
  statesWithRecords: number;
}

export interface SearchFilters {
  query: string;
  state: string;
  city: string;
  segment: string;
  contractType?: string;
  sortBy: "highest_rating" | "most_reviewed" | "best_environment" | "best_benefits" | "newest";
}

export type SeniorityLevel =
  | "Estágio"
  | "Júnior"
  | "Pleno"
  | "Sênior"
  | "Especialista / Lead"
  | "Gerência / Coordenação";

export type WorkModelType = "100% Remoto" | "Híbrido" | "Presencial";

export interface SalaryReport {
  id: string;
  companyId: string;
  companyName: string;
  authorUid?: string;
  role: string;
  seniority: SeniorityLevel;
  contractType: ContractType;
  workSchedule: WorkScheduleType;
  monthlySalary: number;
  yearlyBonus?: number;
  benefits: string[];
  workModel: WorkModelType;
  city: string;
  state: UFState;
  createdAt: string;
  userDisplayName: string;
  helpfulCount: number;
  status?: "approved" | "pending" | "rejected";
  rejectionReason?: string;
  originInterviewId?: string;
  submissionMode?: ContributionInputMode;
}

export interface InterviewReport {
  id: string;
  companyId: string;
  companyName: string;
  authorUid?: string;
  role: string;
  experience: "Positiva" | "Neutra" | "Negativa";
  difficulty: "Fácil" | "Médio" | "Difícil";
  gotOffer: "Recebeu e aceitou" | "Recebeu e recusou" | "Não recebeu proposta" | "Aguardando resposta";
  durationWeeks: number;
  stages: string[];
  questionsAsked: string[];
  advice: string;
  createdAt: string;
  userDisplayName: string;
  helpfulCount: number;
  status?: "approved" | "pending" | "rejected";
  rejectionReason?: string;
  originInterviewId?: string;
  submissionMode?: ContributionInputMode;
}

export type AppViewTab =
  | "home"
  | "companies"
  | "salaries"
  | "compare"
  | "interviews"
  | "explore"
  | "faq"
  | "contact"
  | "profile"
  | "admin"
  | "company-detail";

export type ContributionKind = "review" | "salary" | "interview";
export type ContributionInputMode = "interview" | "free" | "traditional";

export type InterviewCategory =
  | "compensation"
  | "work_environment"
  | "career_growth"
  | "safety_and_structure"
  | "leadership"
  | "benefits"
  | "general_experience"
  | "positive_points"
  | "negative_points"
  | "additional_comments";

export type InterviewWorkflowState =
  | "draft"
  | "identifying_company"
  | "identifying_role"
  | "collecting_experience"
  | "collecting_compensation"
  | "collecting_benefits"
  | "collecting_environment"
  | "collecting_leadership"
  | "collecting_career_growth"
  | "collecting_safety"
  | "collecting_positive_points"
  | "collecting_negative_points"
  | "clarifying_answers"
  | "reviewing"
  | "submitted"
  | "cancelled";

export type AudioCaptureUiState =
  | "idle"
  | "requesting_permission"
  | "recording"
  | "paused"
  | "processing"
  | "transcribed"
  | "error";

export interface InterviewCapabilities {
  transcriptionConfigured: boolean;
  geminiConfigured: boolean;
  transcriptionModel: string;
  geminiModel: string;
  language: string;
  limits: {
    maxAudioSizeMb: number;
    maxAudioDurationSeconds: number;
    audioRetentionHours: number;
    maxFollowUpsPerCategory: number;
    maxFollowUpsTotal: number;
  };
}

export interface InterviewExtractedTopic {
  category: InterviewCategory;
  mentioned: boolean;
  evidence: string;
  normalized_information: string;
  confidence: number;
  needs_confirmation: boolean;
}

export interface InterviewFollowUpQuestion {
  target_category: InterviewCategory;
  question: string;
  reason: string;
  priority: "low" | "medium" | "high";
}

export interface InterviewStructuredFields {
  role?: string;
  department?: string;
  employeeStatus?: "current" | "former";
  contractType?: ContractType;
  workModel?: WorkModelType;
  workShift?: WorkShiftType;
  workYears?: "< 1 ano" | "1 a 2 anos" | "3 a 5 anos" | "mais de 5 anos";
  monthlySalary?: number;
  yearlyBonus?: number;
  seniority?: SeniorityLevel;
  benefits?: string[];
  pros_summary?: string;
  cons_summary?: string;
  additional_comments?: string;
  interview_stages?: string[];
  interview_questions?: string[];
  interview_advice?: string;
  interview_experience?: "Positiva" | "Neutra" | "Negativa";
  interview_difficulty?: "Fácil" | "Médio" | "Difícil";
  interview_got_offer?:
    | "Recebeu e aceitou"
    | "Recebeu e recusou"
    | "Não recebeu proposta"
    | "Aguardando resposta";
  interview_duration_weeks?: number;
}

export interface InterviewInterpretationResult {
  identified_topics: InterviewExtractedTopic[];
  missing_topics: InterviewCategory[];
  contradictions: string[];
  follow_up_questions: InterviewFollowUpQuestion[];
  additional_observations: string[];
  structured_fields?: InterviewStructuredFields;
}

export interface InterviewTranscriptRecord {
  recordingId: string;
  questionKey: string;
  transcriptionProvider: "openai" | "none";
  transcriptionModel: string;
  originalTranscript: string;
  editedTranscript: string;
  processingStatus: "transcribed" | "edited" | "failed";
  durationSeconds?: number;
  createdAt: string;
}

export interface InterviewAnswerRecord {
  id: string;
  interviewId: string;
  questionKey: string;
  category: InterviewCategory;
  originalText: string;
  editedText: string;
  responseMethod: "text" | "voice" | "mixed";
  status: "answered" | "skipped" | "needs_confirmation";
  transcript?: InterviewTranscriptRecord;
  createdAt: string;
  updatedAt: string;
}

export interface InterviewExtractionRecord {
  id: string;
  interviewId: string;
  answerId: string;
  category: InterviewCategory;
  extractedData: string;
  evidence: string;
  confidence: number;
  confirmationStatus: "confirmed" | "needs_confirmation" | "rejected";
  createdAt: string;
}

export interface InterviewAuditEntry {
  id: string;
  action: string;
  previousState: string;
  newState: string;
  createdAt: string;
}

export interface InterviewDraftPayload {
  selectedCompanyId: string;
  customCompanyName?: string;
  customCompanyState?: UFState;
  customCompanyCity?: string;
  // Review fields
  userRole: string;
  department: string;
  employeeStatus: "current" | "former";
  contractType: ContractType;
  workSchedule: WorkScheduleType;
  workShift: WorkShiftType | "";
  workYears: "< 1 ano" | "1 a 2 anos" | "3 a 5 anos" | "mais de 5 anos";
  experienceYear: number;
  generalRating: number | null;
  ratingUnknown?: boolean;
  categoryRatings: {
    salario: number;
    beneficios: number;
    ambiente: number;
    lideranca: number;
    crescimento: number;
    seguranca: number;
  };
  extendedRatings?: Partial<Record<ExtendedCriterionKey, number>>;
  pillarNotApplicable?: Record<string, boolean>;
  title: string;
  pros: string;
  cons: string;
  prosOptOut: boolean;
  consOptOut: boolean;
  freeComment: string;
  // Salary fields
  salRole: string;
  salSeniority: SeniorityLevel;
  salContract: ContractType;
  salMonthly: number;
  salYearlyBonus: number;
  salWorkModel: WorkModelType;
  selectedBenefits: string[];
  // Interview (hiring process) fields
  intRole: string;
  intExperience: "Positiva" | "Neutra" | "Negativa";
  intDifficulty: "Fácil" | "Médio" | "Difícil";
  intGotOffer:
    | "Recebeu e aceitou"
    | "Recebeu e recusou"
    | "Não recebeu proposta"
    | "Aguardando resposta";
  intDurationWeeks: number;
  intStages: string;
  intQuestion1: string;
  intQuestion2: string;
  intAdvice: string;
  // Free narrative text & voice
  freeNarrativeText: string;
}

export interface InterviewSession {
  id: string;
  userId: string;
  contributionId: string;
  contributionType: ContributionKind;
  activeMode: ContributionInputMode;
  companyId: string;
  currentStep: string;
  workflowState: InterviewWorkflowState;
  status: "draft" | "reviewing" | "submitted" | "cancelled";
  completionPercentage: number;
  answeredCategories: InterviewCategory[];
  skippedQuestionKeys: string[];
  followUpCountsByCategory: Partial<Record<InterviewCategory, number>>;
  totalFollowUpsAsked: number;
  askedFollowUpQuestions: string[];
  pendingFollowUps: InterviewFollowUpQuestion[];
  identifiedTopics: InterviewExtractedTopic[];
  missingTopics: InterviewCategory[];
  contradictions: string[];
  answers: Record<string, InterviewAnswerRecord>;
  draftPayload: InterviewDraftPayload;
  auditTrail: InterviewAuditEntry[];
  submittedContributionId?: string;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
}

// ============================================================================
// DIRETÓRIO EMPRESARIAL NACIONAL — MODELO RELACIONAL (5 ENTIDADES + TAXONOMIA)
// ============================================================================

export type VerificationStatus =
  | "confirmado_fonte_oficial"
  | "confirmado_registro_publico"
  | "confirmado_fontes_independentes"
  | "parcialmente_confirmado"
  | "pendente_verificacao"
  | "informacao_historica"
  | "informacao_divergente";

export type DirectorySourceType =
  | "site_oficial"
  | "pagina_unidades"
  | "documento_oficial"
  | "registro_publico"
  | "documento_governamental"
  | "relatorio_anual"
  | "comunicado_oficial"
  | "veiculo_confiavel"
  | "outra_fonte_verificavel";

export interface DirectorySource {
  id: string;
  sourceType: DirectorySourceType;
  name: string;
  url?: string | null;
  consultedAt: string;
  infoDate?: string | null;
  confirmedSummary?: string;
  partialNotes?: string;
  pendingNotes?: string;
  verificationNotes?: string;
}

export interface OfficialCnaeEntry {
  code: string;
  description: string;
  isPrimary?: boolean;
}

export interface EconomicClassificationLink {
  sector: string;
  segment: string;
  specialty?: string;
  productsOrServices?: string[];
  cnaes?: OfficialCnaeEntry[];
}

export type TaxonomyLevel = "sector" | "segment" | "specialty" | "product_service";

export interface EconomicTaxonomyNode {
  id: string;
  level: TaxonomyLevel;
  name: string;
  parentId?: string | null;
  cnaeCodes?: string[];
  isCustom?: boolean;
}

export type EstablishmentCategoryGroup =
  | "industrial"
  | "comercial"
  | "administrativo"
  | "logistica"
  | "tecnologia_pesquisa"
  | "servicos"
  | "saude_educacao"
  | "outro";

export type EstablishmentOperationalStatus =
  | "ativo"
  | "em_implantacao"
  | "temporariamente_fechado"
  | "encerrado"
  | "desativado"
  | "situacao_desconhecida"
  | "pendente_confirmacao";

export type OperationRelationshipType =
  | "propria"
  | "franquia"
  | "revendedor"
  | "distribuidor"
  | "concessionario"
  | "parceiro_comercial"
  | "operador_independente"
  | "terceirizada";

export type LocationAccuracy = "exata" | "aproximada" | "pendente";

export interface EstablishmentPhoto {
  id: string;
  establishmentId: string;
  category:
    | "fachada"
    | "entrada"
    | "instalacoes"
    | "atendimento"
    | "loja"
    | "fabrica"
    | "centro_distribuicao"
    | "escritorio"
    | "laboratorio";
  url: string;
  description: string;
  sourceName: string;
  capturedAt?: string;
  authorizationNote?: string;
  verificationStatus: VerificationStatus;
}

export interface BusinessGroup {
  id: string;
  slug: string;
  officialName: string;
  tradeName: string;
  institutionalDescription: string;
  historySummary?: string;
  originCountry: string;
  operatingCountries: string[];
  officialWebsite?: string | null;
  officialLogoUrl?: string | null;
  logoSourceUrl?: string | null;
  logoConsultedAt?: string | null;
  logoPending?: boolean;
  economicSectors: string[];
  segments: string[];
  mainProductsOrServices?: string[];
  foundedDate?: string | null;
  operationalStatus: "ativo" | "em_reestruturacao" | "incorporado" | "encerrado" | "pendente_verificacao";
  verificationStatus: VerificationStatus;
  sourceIds: string[];
  lastVerifiedAt: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Brand {
  id: string;
  slug: string;
  name: string;
  logoUrl?: string | null;
  logoSourceUrl?: string | null;
  logoConsultedAt?: string | null;
  logoPending?: boolean;
  description: string;
  businessGroupId?: string | null;
  ownerCompanyId?: string | null;
  operatingCompanyIds?: string[];
  segment: string;
  economicTaxonomy?: EconomicClassificationLink;
  productsOrServices: string[];
  officialWebsite?: string | null;
  operatingCountries: string[];
  status: "ativa" | "descontinuada" | "licenciada" | "pendente_verificacao";
  verificationStatus: VerificationStatus;
  sourceIds: string[];
  lastVerifiedAt: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Establishment {
  id: string;
  slug: string;
  unitName: string;
  businessGroupId?: string | null;
  companyId: string;
  brandIds: string[];
  primaryBrandId?: string | null;
  relationshipType: OperationRelationshipType;
  categoryGroup: EstablishmentCategoryGroup;
  establishmentType: string;
  secondaryTypes?: string[];
  primaryActivityId?: string | null;
  secondaryActivityIds?: string[];
  economicTaxonomy: EconomicClassificationLink;
  cnaes?: OfficialCnaeEntry[];
  country: string;
  countryCode: string;
  state: UFState;
  city: string;
  cityIbgeId?: string;
  neighborhood?: string;
  address?: string | null;
  postalCode?: string | null;
  coordinates?: CompanyCoordinates | null;
  locationAccuracy: LocationAccuracy;
  publicPhone?: string | null;
  officialUrl?: string | null;
  operationalStatus: EstablishmentOperationalStatus;
  openedAt?: string | null;
  closedAt?: string | null;
  verificationStatus: VerificationStatus;
  sourceIds: string[];
  reliabilityGrade?: ReliabilityGrade;
  pendingFields?: string[];
  photos?: EstablishmentPhoto[];
  lastVerifiedAt: string;
  createdAt: string;
  updatedAt?: string;
}

export interface EstablishmentActivity {
  id: string;
  establishmentId: string;
  role: "principal" | "secundaria";
  activityName: string;
  operationalFunction: string;
  sector: string;
  segment: string;
  specialty?: string;
  productsOrServices?: string[];
  cnaeCode?: string | null;
  sourceIds: string[];
  verificationStatus: VerificationStatus;
}

export type EstablishmentHistoryEventType =
  | "abertura"
  | "inicio_atividades"
  | "encerramento"
  | "mudanca_endereco"
  | "mudanca_atividade"
  | "alteracao_empresa"
  | "mudanca_marca"
  | "reestruturacao"
  | "aquisicao"
  | "incorporacao"
  | "desmembramento"
  | "correcao_cadastral";

export interface EstablishmentHistoryEvent {
  id: string;
  entityType: "group" | "company" | "brand" | "establishment";
  entityId: string;
  eventType: EstablishmentHistoryEventType;
  fieldChanged?: string;
  previousValue?: string | null;
  newValue?: string | null;
  eventDate?: string | null;
  recordedAt: string;
  sourceId?: string | null;
  sourceLabel: string;
  notes?: string;
}

export interface DuplicateCandidate {
  id: string;
  entityType: "company" | "brand" | "establishment";
  primaryId: string;
  primaryLabel: string;
  candidateId: string;
  candidateLabel: string;
  matchReasons: Array<
    | "cnpj"
    | "razao_social"
    | "nome_semelhante"
    | "endereco"
    | "marca_igual"
    | "filial_pj"
    | "mudanca_nome"
  >;
  confidence: "alto" | "medio" | "baixo";
  status: "pendente_revisao" | "separados_confirmado" | "fundido_manual";
  notes: string;
  detectedAt: string;
}

export interface GroupComputedMetrics {
  totalCompanies: number;
  totalBrands: number;
  totalConfirmedEstablishments: number;
  totalFactories: number;
  totalStores: number;
  totalOwnStores: number;
  totalFranchiseOrPartnerStores: number;
  totalDistributionCenters: number;
  totalAdministrativeUnits: number;
  totalTechnicalUnits: number;
  totalServiceUnits: number;
  totalHealthEducationUnits: number;
  statesWithPresence: UFState[];
  municipalitiesCount: number;
  historicalOrClosedCount: number;
  pendingConfirmationCount: number;
}

export interface NationalDirectoryDataset {
  groups: BusinessGroup[];
  companies: Company[];
  brands: Brand[];
  establishments: Establishment[];
  activities: EstablishmentActivity[];
  sources: DirectorySource[];
  history: EstablishmentHistoryEvent[];
  duplicates: DuplicateCandidate[];
}


