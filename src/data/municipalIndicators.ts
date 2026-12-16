import { PublicSourceRecord } from "../types";

export interface MunicipalIndicatorRecord {
  id: string;
  cityName: string;
  state: "SC";
  cityIbgeId: string;
  title: string;
  metricValue: string;
  referencePeriod: string;
  category:
    | "emprego_formal_caged"
    | "estoque_vinculos"
    | "massa_salarial_local"
    | "acidentes_sst";
  scopeNote: string;
  sourceName: string;
  sourceUrl: string;
  reliabilityGrade: "A" | "B";
}

export interface ExcludedEntityAuditRecord {
  requestedName: string;
  verifiedIdentity: string;
  cnpj: string;
  address: string;
  decision: "excluida_sem_dados_trabalhistas" | "removida_ficticia";
  reason: string;
}

export const JOINVILLE_MUNICIPAL_DISCLAIMER =
  "Indicadores agregados do município de Joinville (SC) refletem dados estatísticos oficiais da cidade (Novo CAGED, RAIS, FIESC e Secretaria Municipal de Saúde). Nunca atribuir esses números a uma empresa individualmente.";

export const JOINVILLE_MUNICIPAL_INDICATORS: MunicipalIndicatorRecord[] = [
  {
    id: "jvl-ind-caged-2024",
    cityName: "Joinville",
    state: "SC",
    cityIbgeId: "4209102",
    title: "Saldo Líquido de Vagas Formais (Novo CAGED 2024)",
    metricValue: "+10.542 novas vagas líquidas",
    referencePeriod: "Jan–Dez 2024",
    category: "emprego_formal_caged",
    scopeNote:
      "175.595 admissões vs. 165.053 desligamentos; destaque para Serviços (+4.893) e Indústria (+3.247).",
    sourceName: "Prefeitura de Joinville / Novo CAGED MTE",
    sourceUrl: "https://www.joinville.sc.gov.br",
    reliabilityGrade: "A",
  },
  {
    id: "jvl-ind-caged-2025",
    cityName: "Joinville",
    state: "SC",
    cityIbgeId: "4209102",
    title: "Saldo Consolidado de Empregos Formais (Novo CAGED 2025)",
    metricValue: "~7.500 a 7.800 vagas líquidas",
    referencePeriod: "2025",
    category: "emprego_formal_caged",
    scopeNote:
      "Manutenção de crescimento líquido positivo puxado pela cadeia metalmecânica, plásticos e serviços industriais.",
    sourceName: "Novo CAGED / Ministério do Trabalho e Emprego",
    sourceUrl: "https://www.gov.br/trabalho-e-emprego",
    reliabilityGrade: "A",
  },
  {
    id: "jvl-ind-estoque-clt",
    cityName: "Joinville",
    state: "SC",
    cityIbgeId: "4209102",
    title: "Estoque Total de Vínculos Formais Ativos em Joinville",
    metricValue: "~240.000 a 247.000 vínculos CLT",
    referencePeriod: "2024–2025",
    category: "estoque_vinculos",
    scopeNote:
      "Maior polo empregador industrial e de serviços de Santa Catarina em volume absoluto de carteiras assinadas.",
    sourceName: "RAIS / Novo CAGED / Observatório FIESC",
    sourceUrl: "https://observatorio.fiesc.com.br",
    reliabilityGrade: "A",
  },
  {
    id: "jvl-ind-salario-medio",
    cityName: "Joinville",
    state: "SC",
    cityIbgeId: "4209102",
    title: "Faixa Salarial Média Municipal Agregada (CLT)",
    metricValue: "R$ 3.300 a R$ 4.100+",
    referencePeriod: "2024–2025",
    category: "massa_salarial_local",
    scopeNote:
      "Variação agregada entre segmentos operacionais de comércio/serviços e funções técnicas da indústria de transformação.",
    sourceName: "RAIS / CAGED / IBGE Cidades (Joinville)",
    sourceUrl: "https://cidades.ibge.gov.br/brasil/sc/joinville",
    reliabilityGrade: "A",
  },
  {
    id: "jvl-ind-sst-2024",
    cityName: "Joinville",
    state: "SC",
    cityIbgeId: "4209102",
    title: "Notificações de Acidentes de Trabalho no Município",
    metricValue: "7.094 notificações em Joinville (2024)",
    referencePeriod: "2024 (Plano Municipal 2026–2029)",
    category: "acidentes_sst",
    scopeNote:
      "1º lugar em volume absoluto em SC devido à alta concentração industrial e metalmecânica (~37 mil notificações em SC em 2024 e ~39 mil em 2025).",
    sourceName: "Observatório FIESC / Plano Municipal de Saúde de Joinville 2026–2029",
    sourceUrl: "https://observatorio.fiesc.com.br",
    reliabilityGrade: "A",
  },
];

export const EXCLUDED_OR_AUDITED_ENTITIES: ExcludedEntityAuditRecord[] = [
  {
    requestedName: "Blackdever",
    verifiedIdentity: "Blackdever Serviços Premium Ltda.",
    cnpj: "17.874.622/0001-41",
    address: "Uberlândia - MG (situação cadastral baixada / inapta, sem atuação em Joinville-SC)",
    decision: "excluida_sem_dados_trabalhistas",
    reason:
      "Empresa com sede em Uberlândia (MG), situação cadastral baixada/inapta na Receita Federal e sem operação ou evidência trabalhista em Joinville-SC (removida conforme critério estrito de territorialidade e empresas ativas).",
  },
  {
    requestedName: "Metalúrgica Duque S.A.",
    verifiedIdentity: "Metalúrgica Duque S.A.",
    cnpj: "84.683.762/0001-20",
    address: "Rua Humaitá, Joinville - SC (atividades industriais encerradas)",
    decision: "excluida_sem_dados_trabalhistas",
    reason:
      "Empresa histórica de Joinville que encerrou suas atividades industriais regulares (sem operação empregadora ativa vigente; excluída do catálogo ativo de empregadores).",
  },
  {
    requestedName: "CHR Empreendimentos",
    verifiedIdentity: "CRH Empreendimentos e Participações S/A (holding patrimonial)",
    cnpj: "79.409.348/0001-97",
    address: "Rua Xavantes, 54, Atiradores, Joinville - SC",
    decision: "excluida_sem_dados_trabalhistas",
    reason:
      "Não localizada como empregadora sob a grafia 'CHR Empreendimentos'. O registro real correspondente é a holding CRH Empreendimentos e Participações S/A, sem relatos trabalhistas públicos em Indeed, Glassdoor ou InfoJobs (excluída do catálogo público ativo por ausência de evidência empregadora).",
  },
  {
    requestedName: "Catálogo demonstrativo anterior (comp-1 a comp-11)",
    verifiedIdentity: "Empresas fictícias de demonstração nacional removidas",
    cnpj: "N/A",
    address: "Removidas na migração para base real pesquisada de Joinville (SC)",
    decision: "removida_ficticia",
    reason:
      "Empresas demonstrativas removidas do catálogo inicial por não corresponderem a empregadores reais pesquisados.",
  },
];

export const JOINVILLE_RESEARCH_METHODOLOGY_SOURCES: PublicSourceRecord[] = [
  {
    id: "src-jvl-caged",
    title: "Novo CAGED / RAIS — Ministério do Trabalho e Emprego (Joinville - IBGE 4209102)",
    category: "indicador_municipal",
    reliabilityGrade: "A",
    url: "https://www.gov.br/trabalho-e-emprego",
    referencePeriod: "2016–2025",
  },
  {
    id: "src-jvl-fiesc",
    title: "Observatório FIESC & Plano Municipal de Saúde de Joinville 2026–2029",
    category: "indicador_municipal",
    reliabilityGrade: "A",
    url: "https://observatorio.fiesc.com.br",
    referencePeriod: "2024–2026",
  },
  {
    id: "src-jvl-mpt",
    title: "Ministério Público do Trabalho em Santa Catarina (PRT-12 / Joinville)",
    category: "juridico",
    reliabilityGrade: "A",
    url: "https://www.prt12.mpt.mp.br",
    referencePeriod: "2020–2026",
  },
];
