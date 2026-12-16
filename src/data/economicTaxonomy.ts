import type {
  CompanySegment,
  EconomicTaxonomyNode,
  EstablishmentCategoryGroup,
  OfficialCnaeEntry,
  VerificationStatus,
} from "../types";

export interface TaxonomySectorDefinition {
  id: string;
  name: string;
  legacyCompanySegment: CompanySegment;
  segments: Array<{
    id: string;
    name: string;
    specialties: Array<{
      id: string;
      name: string;
      productsOrServices: string[];
      cnaes?: OfficialCnaeEntry[];
    }>;
  }>;
}

export interface EstablishmentTypeOption {
  categoryGroup: EstablishmentCategoryGroup;
  groupLabel: string;
  types: string[];
}

export const ESTABLISHMENT_TYPE_CATALOG: EstablishmentTypeOption[] = [
  {
    categoryGroup: "industrial",
    groupLabel: "Industrial e produtivo",
    types: [
      "Fábrica",
      "Unidade de produção",
      "Unidade de montagem",
      "Unidade de processamento",
      "Unidade de beneficiamento",
      "Unidade de confecção",
      "Unidade de fabricação",
      "Unidade de transformação",
      "Planta industrial",
      "Unidade de envase",
      "Unidade de embalagem",
      "Frigorífico",
    ],
  },
  {
    categoryGroup: "comercial",
    groupLabel: "Comercial e varejista",
    types: [
      "Loja própria",
      "Loja franqueada",
      "Loja de departamento",
      "Supermercado",
      "Hipermercado",
      "Atacarejo",
      "Loja de conveniência",
      "Loja especializada",
      "Loja de shopping",
      "Concessionária",
      "Revenda",
      "Ponto de venda",
      "Showroom",
    ],
  },
  {
    categoryGroup: "administrativo",
    groupLabel: "Administrativo e corporativo",
    types: [
      "Matriz",
      "Sede administrativa",
      "Escritório regional",
      "Escritório comercial",
      "Escritório financeiro",
      "Escritório de recursos humanos",
      "Escritório de operações",
      "Centro de gestão",
      "Unidade administrativa",
    ],
  },
  {
    categoryGroup: "logistica",
    groupLabel: "Logística",
    types: [
      "Centro de distribuição",
      "Armazém",
      "Depósito",
      "Terminal logístico",
      "Centro de abastecimento",
      "Base operacional",
      "Centro de separação de pedidos",
      "Unidade de transporte",
      "Terminal portuário",
    ],
  },
  {
    categoryGroup: "tecnologia_pesquisa",
    groupLabel: "Tecnologia, engenharia e pesquisa",
    types: [
      "Centro de pesquisa",
      "Centro de desenvolvimento",
      "Laboratório",
      "Centro de engenharia",
      "Unidade de testes",
      "Centro tecnológico",
      "Unidade de inovação",
      "Escritório de desenvolvimento de software",
      "Centro técnico",
    ],
  },
  {
    categoryGroup: "servicos",
    groupLabel: "Serviços e atendimento",
    types: [
      "Central de atendimento",
      "Unidade de assistência técnica",
      "Oficina",
      "Centro de manutenção",
      "Unidade de suporte",
      "Posto de atendimento",
      "Agência",
      "Unidade de serviços",
    ],
  },
  {
    categoryGroup: "saude_educacao",
    groupLabel: "Saúde e educação",
    types: [
      "Hospital",
      "Clínica",
      "Laboratório de análises",
      "Centro médico",
      "Escola",
      "Centro de treinamento",
      "Unidade educacional",
      "Centro de capacitação",
    ],
  },
  {
    categoryGroup: "outro",
    groupLabel: "Outros estabelecimentos",
    types: ["Operação Local", "Unidade Mista", "Outro estabelecimento"],
  },
];

export const CORE_ECONOMIC_TAXONOMY: TaxonomySectorDefinition[] = [
  {
    id: "sec-industria",
    name: "Indústria",
    legacyCompanySegment: "Indústria & Energia",
    segments: [
      {
        id: "seg-metalurgia-fundicao",
        name: "Metalurgia e Fundição",
        specialties: [
          {
            id: "esp-fundicao-ferro",
            name: "Fundição de ferro e componentes automotivos",
            productsOrServices: ["Blocos de motor", "Cabeçotes", "Componentes automotivos"],
            cnaes: [{ code: "2451-2/00", description: "Fundição de ferro e aço" }],
          },
          {
            id: "esp-usinagem-fixadores",
            name: "Usinagem, fixadores e fundição sob pressão",
            productsOrServices: ["Parafusos e fixadores", "Peças usinadas", "Componentes de alumínio"],
            cnaes: [{ code: "2599-3/99", description: "Fabricação de outros produtos de metal" }],
          },
        ],
      },
      {
        id: "seg-eletroeletronicos",
        name: "Eletroeletrônicos e Eletrodomésticos",
        specialties: [
          {
            id: "esp-eletrodomesticos",
            name: "Produção de eletrodomésticos",
            productsOrServices: ["Refrigeradores", "Lavadoras", "Fogões", "Secadoras"],
            cnaes: [{ code: "2751-1/00", description: "Fabricação de fogões, refrigeradores e máquinas de lavar" }],
          },
          {
            id: "esp-compressores-motores",
            name: "Fabricação de motores elétricos e compressores",
            productsOrServices: ["Compressores herméticos", "Motores elétricos", "Transformadores", "Automação industrial"],
            cnaes: [{ code: "2710-4/01", description: "Fabricação de geradores de corrente contínua e alternada" }],
          },
        ],
      },
      {
        id: "seg-calcados-confeccao",
        name: "Calçados, Moda e Têxtil",
        specialties: [
          {
            id: "esp-calcados-esportivos",
            name: "Fabricação de calçados esportivos e confecção",
            productsOrServices: ["Calçados esportivos", "Vestuário esportivo", "Acessórios têxteis"],
            cnaes: [{ code: "1531-9/01", description: "Fabricação de calçados de couro e materiais sintéticos" }],
          },
          {
            id: "esp-cama-mesa-banho",
            name: "Têxtil cama, mesa, banho e decoração",
            productsOrServices: ["Toalhas", "Jogos de cama", "Tecidos planos"],
            cnaes: [{ code: "1351-1/00", description: "Fabricação de artefatos têxteis para uso doméstico" }],
          },
        ],
      },
      {
        id: "seg-plasticos-construcao",
        name: "Plásticos e Materiais para Construção",
        specialties: [
          {
            id: "esp-tubos-conexoes",
            name: "Fabricação de tubos, conexões e metais sanitários",
            productsOrServices: ["Tubos de PVC", "Conexões hidráulicas", "Torneiras e registros"],
            cnaes: [{ code: "2229-3/02", description: "Fabricação de artefatos de material plástico para uso industrial" }],
          },
        ],
      },
      {
        id: "seg-cosmeticos-higiene",
        name: "Cosméticos e Higiene Pessoal",
        specialties: [
          {
            id: "esp-producao-cosmeticos",
            name: "Produção de cosméticos e perfumaria",
            productsOrServices: ["Perfumaria", "Maquiagem", "Cuidados pessoais"],
            cnaes: [{ code: "2063-1/00", description: "Fabricação de cosméticos, produtos de perfumaria e de higiene pessoal" }],
          },
        ],
      },
      {
        id: "seg-maquinas-equipamentos",
        name: "Máquinas e Equipamentos",
        specialties: [
          {
            id: "esp-compressores-ar",
            name: "Compressores de ar e autopeças pesadas",
            productsOrServices: ["Compressores industriais", "Freios e peças automotivas"],
            cnaes: [{ code: "2814-3/01", description: "Fabricação de compressores para uso industrial" }],
          },
        ],
      },
      {
        id: "seg-energia-oleo-gas",
        name: "Energia, Óleo, Gás e Refino",
        specialties: [
          {
            id: "esp-refino-petroleo",
            name: "Refino de petróleo, combustíveis e energia",
            productsOrServices: ["Diesel", "Gasolina", "Lubrificantes"],
            cnaes: [{ code: "1921-7/00", description: "Fabricação de produtos do refino de petróleo" }],
          },
        ],
      },
      {
        id: "seg-mineracao-siderurgia",
        name: "Mineração e Siderurgia",
        specialties: [
          {
            id: "esp-extracao-mineral",
            name: "Extração e pelotização de minério",
            productsOrServices: ["Minério de ferro", "Pelotas de ferro"],
            cnaes: [{ code: "0710-3/01", description: "Extração de minério de ferro" }],
          },
        ],
      },
      {
        id: "seg-aeronautica-defesa",
        name: "Aeronáutica e Defesa",
        specialties: [
          {
            id: "esp-fabricacao-aeronaves",
            name: "Fabricação de aeronaves e engenharia aeronáutica",
            productsOrServices: ["Jatos comerciais e executivos", "Aeronaves de defesa"],
            cnaes: [{ code: "3041-5/00", description: "Fabricação de aeronaves" }],
          },
        ],
      },
    ],
  },
  {
    id: "sec-alimentacao",
    name: "Alimentação e Agroindústria",
    legacyCompanySegment: "Agronegócio",
    segments: [
      {
        id: "seg-alimentos-proteina",
        name: "Processamento de Alimentos e Proteínas",
        specialties: [
          {
            id: "esp-processamento-carnes",
            name: "Processamento de carnes e alimentos preparados",
            productsOrServices: ["Cortes bovinos", "Aves e suínos", "Alimentos industrializados"],
            cnaes: [{ code: "1011-2/01", description: "Frigorífico - abate de bovinos" }],
          },
        ],
      },
      {
        id: "seg-bebidas-alimentos",
        name: "Bebidas e Processamento de Alimentos",
        specialties: [
          {
            id: "esp-cervejaria-bebidas",
            name: "Fabricação e distribuição de cervejas e bebidas",
            productsOrServices: ["Cervejas", "Refrigerantes"],
            cnaes: [{ code: "1113-5/02", description: "Fabricação de cervejas e chopes" }],
          },
        ],
      },
    ],
  },
  {
    id: "sec-comercio",
    name: "Comércio",
    legacyCompanySegment: "Varejo & E-Commerce",
    segments: [
      {
        id: "seg-varejo-beleza",
        name: "Varejo de Cosméticos e Perfumaria",
        specialties: [
          {
            id: "esp-lojas-cosmeticos",
            name: "Comércio varejista especializado de beleza",
            productsOrServices: ["Atendimento ao consumidor", "Franquias", "Lojas próprias"],
            cnaes: [{ code: "4772-5/00", description: "Comércio varejista de cosméticos, produtos de perfumaria e higiene pessoal" }],
          },
        ],
      },
      {
        id: "seg-varejo-moda",
        name: "Varejo de Moda e Artigos Esportivos",
        specialties: [
          {
            id: "esp-comercio-roupas-calcados",
            name: "Comércio de vestuário e calçados",
            productsOrServices: ["Moda esportiva", "Calçados", "Atendimento em loja"],
            cnaes: [{ code: "4781-4/00", description: "Comércio varejista de artigos do vestuário e acessórios" }],
          },
        ],
      },
      {
        id: "seg-supermercados-atacarejo",
        name: "Supermercados e Atacarejo",
        specialties: [
          {
            id: "esp-comercio-alimentos",
            name: "Comércio varejista e atacadista alimentar",
            productsOrServices: ["Mercearia", "Perecíveis", "Operação de loja"],
            cnaes: [{ code: "4711-3/02", description: "Comércio varejista de mercadorias em geral, com predominância de produtos alimentícios - supermercados" }],
          },
        ],
      },
      {
        id: "seg-ecommerce-plataformas",
        name: "E-Commerce e Plataformas Digitais",
        specialties: [
          {
            id: "esp-marketplace-varejo-digital",
            name: "Marketplace e varejo digital multicanal",
            productsOrServices: ["Marketplace", "E-commerce nacional"],
            cnaes: [{ code: "4713-0/02", description: "Lojas de variedades, exceto lojas de departamentos ou magazines" }],
          },
        ],
      },
    ],
  },
  {
    id: "sec-logistica",
    name: "Transporte e Logística",
    legacyCompanySegment: "Logística",
    segments: [
      {
        id: "seg-armazenagem-distribuicao",
        name: "Armazenagem e Distribuição",
        specialties: [
          {
            id: "esp-cd-acabados",
            name: "Armazenagem e expedição de produtos acabados",
            productsOrServices: ["Separação de pedidos", "Expedição regional", "Operação portuária"],
            cnaes: [{ code: "5211-7/99", description: "Depósitos de mercadorias para terceiros, exceto armazéns gerais" }],
          },
        ],
      },
      {
        id: "seg-transporte-rodoviario",
        name: "Transporte Rodoviário e Urbano",
        specialties: [
          {
            id: "esp-cargas-passageiros",
            name: "Transporte de cargas e mobilidade urbana",
            productsOrServices: ["Frete rodoviário", "Transporte coletivo"],
            cnaes: [{ code: "4930-2/02", description: "Transporte rodoviário de carga" }],
          },
        ],
      },
      {
        id: "seg-mobilidade-locacao",
        name: "Mobilidade, Locação e Transporte de Passageiros",
        specialties: [
          {
            id: "esp-locacao-frotas",
            name: "Locação de veículos e gestão de frotas",
            productsOrServices: ["Locação diária", "Gestão de frotas"],
            cnaes: [{ code: "7711-0/00", description: "Locação de automóveis sem condutor" }],
          },
        ],
      },
    ],
  },
  {
    id: "sec-tecnologia",
    name: "Tecnologia",
    legacyCompanySegment: "Tecnologia",
    segments: [
      {
        id: "seg-software-engenharia",
        name: "Software, P&D e Engenharia",
        specialties: [
          {
            id: "esp-dev-software",
            name: "Desenvolvimento de software e sistemas corporativos",
            productsOrServices: ["ERP", "Plataformas digitais", "Engenharia de produto"],
            cnaes: [{ code: "6201-5/01", description: "Desenvolvimento de programas de computador sob encomenda" }],
          },
        ],
      },
      {
        id: "seg-telecom-conectividade",
        name: "Telecomunicações e Conectividade",
        specialties: [
          {
            id: "esp-telefonia-fibra",
            name: "Telefonia móvel, banda larga fibra e serviços digitais",
            productsOrServices: ["Telefonia móvel 5G", "Fibra óptica"],
            cnaes: [{ code: "6120-5/01", description: "Telefonia móvel celular" }],
          },
        ],
      },
    ],
  },
  {
    id: "sec-servicos",
    name: "Serviços",
    legacyCompanySegment: "Serviços",
    segments: [
      {
        id: "seg-facilities-atendimento",
        name: "Facilities, Apoio Operacional e Atendimento",
        specialties: [
          {
            id: "esp-limpeza-seguranca",
            name: "Conservação, segurança patrimonial e suporte",
            productsOrServices: ["Serviços de limpeza", "Monitoramento", "Terceirização predial"],
            cnaes: [{ code: "8121-4/00", description: "Limpeza em prédios e em domicílios" }],
          },
        ],
      },
    ],
  },
  {
    id: "sec-saude",
    name: "Saúde",
    legacyCompanySegment: "Saúde",
    segments: [
      {
        id: "seg-hospitais-clinicas",
        name: "Serviços Hospitalares, Clínicas e Farmacêutico",
        specialties: [
          {
            id: "esp-atendimento-medico",
            name: "Assistência hospitalar e diagnóstica",
            productsOrServices: ["Internação", "Pronto atendimento", "Análises clínicas"],
            cnaes: [{ code: "8610-1/01", description: "Atividades de atendimento hospitalar" }],
          },
        ],
      },
    ],
  },
  {
    id: "sec-educacao",
    name: "Educação",
    legacyCompanySegment: "Educação",
    segments: [
      {
        id: "seg-ensino-capacitacao",
        name: "Ensino Técnico, Superior e Capacitação",
        specialties: [
          {
            id: "esp-formacao-profissional",
            name: "Formação profissional e centros de treinamento",
            productsOrServices: ["Cursos técnicos", "Educação corporativa"],
            cnaes: [{ code: "8541-4/00", description: "Educação profissional de nível técnico" }],
          },
        ],
      },
    ],
  },
  {
    id: "sec-construcao",
    name: "Construção",
    legacyCompanySegment: "Construção & Engenharia",
    segments: [
      {
        id: "seg-engenharia-obras",
        name: "Engenharia, Obras e Saneamento",
        specialties: [
          {
            id: "esp-incorporacao-obras",
            name: "Execução de obras e infraestrutura",
            productsOrServices: ["Obras civis", "Projetos estruturais"],
            cnaes: [{ code: "4120-4/00", description: "Construção de edifícios" }],
          },
        ],
      },
    ],
  },
  {
    id: "sec-financeiro",
    name: "Financeiro",
    legacyCompanySegment: "Financeiro",
    segments: [
      {
        id: "seg-servicos-financeiros",
        name: "Serviços Financeiros e Cooperativismo",
        specialties: [
          {
            id: "esp-credito-atendimento",
            name: "Atendimento bancário e crédito cooperativo",
            productsOrServices: ["Agências", "Serviços financeiros"],
            cnaes: [{ code: "6424-7/01", description: "Bancos cooperativos" }],
          },
        ],
      },
      {
        id: "seg-bancos-pagamentos",
        name: "Serviços Financeiros e Bancários",
        specialties: [
          {
            id: "esp-bancos-multiplos",
            name: "Banco múltiplo e meios de pagamento",
            productsOrServices: ["Contas digitais", "Crédito e adquirência"],
            cnaes: [{ code: "6422-1/00", description: "Bancos múltiplos, com carteira comercial" }],
          },
        ],
      },
    ],
  },
];

const CUSTOM_TAXONOMY_NODES: EconomicTaxonomyNode[] = [];

export function getVerificationStatusLabel(status: VerificationStatus): string {
  const map: Record<VerificationStatus, string> = {
    confirmado_fonte_oficial: "Confirmado por fonte oficial",
    confirmado_registro_publico: "Confirmado por registro público",
    confirmado_fontes_independentes: "Confirmado por fontes independentes",
    parcialmente_confirmado: "Parcialmente confirmado",
    pendente_verificacao: "Pendente de verificação",
    informacao_historica: "Informação histórica",
    informacao_divergente: "Informação divergente",
  };
  return map[status] || status;
}

export function getOperationalStatusLabel(status: string): string {
  const map: Record<string, string> = {
    ativo: "Ativo",
    em_implantacao: "Em implantação",
    temporariamente_fechado: "Temporariamente fechado",
    encerrado: "Encerrado",
    desativado: "Desativado",
    situacao_desconhecida: "Situação desconhecida",
    pendente_confirmacao: "Pendente de confirmação",
  };
  return map[status] || status;
}

export function getRelationshipTypeLabel(rel: string): string {
  const map: Record<string, string> = {
    propria: "Unidade própria",
    franquia: "Franquia",
    revendedor: "Revendedor",
    distribuidor: "Distribuidor",
    concessionario: "Concessionário",
    parceiro_comercial: "Parceiro comercial",
    operador_independente: "Operador independente",
    terceirizada: "Operação terceirizada",
  };
  return map[rel] || rel;
}

export function getAllTaxonomySectors(): string[] {
  const customSectors = CUSTOM_TAXONOMY_NODES.filter((n) => n.level === "sector").map((n) => n.name);
  return Array.from(new Set([...CORE_ECONOMIC_TAXONOMY.map((s) => s.name), ...customSectors]));
}

export function getSegmentsForSector(sectorName?: string): string[] {
  const base: string[] = [];
  for (const sec of CORE_ECONOMIC_TAXONOMY) {
    if (!sectorName || sec.name.toLowerCase() === sectorName.toLowerCase()) {
      base.push(...sec.segments.map((sg) => sg.name));
    }
  }
  for (const custom of CUSTOM_TAXONOMY_NODES) {
    if (custom.level === "segment") {
      if (!sectorName || custom.parentId === sectorName) base.push(custom.name);
    }
  }
  return Array.from(new Set(base));
}

export function registerCustomTaxonomyNode(node: Omit<EconomicTaxonomyNode, "id" | "isCustom">): EconomicTaxonomyNode {
  const cleanName = node.name.trim();
  const id = `tax-custom-${node.level}-${cleanName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")}`;
  const existing = CUSTOM_TAXONOMY_NODES.find((n) => n.id === id);
  if (existing) return existing;
  const created: EconomicTaxonomyNode = { ...node, id, name: cleanName, isCustom: true };
  CUSTOM_TAXONOMY_NODES.push(created);
  return created;
}

export function getCustomTaxonomyNodes(): EconomicTaxonomyNode[] {
  return [...CUSTOM_TAXONOMY_NODES];
}

export function inferTaxonomyFromLegacyCompanySegment(
  segment: CompanySegment,
  cnaeText?: string
): { sector: string; segment: string; specialty?: string } {
  const cnaeLower = (cnaeText || "").toLowerCase();
  if (cnaeLower.includes("fundi")) {
    return {
      sector: "Indústria",
      segment: "Metalurgia e Fundição",
      specialty: "Fundição de ferro e componentes automotivos",
    };
  }
  if (cnaeLower.includes("refrigerador") || cnaeLower.includes("eletrodom")) {
    return {
      sector: "Indústria",
      segment: "Eletroeletrônicos e Eletrodomésticos",
      specialty: "Produção de eletrodomésticos",
    };
  }
  if (cnaeLower.includes("calçad") || cnaeLower.includes("calcad") || cnaeLower.includes("confec")) {
    return {
      sector: "Indústria",
      segment: "Calçados, Moda e Têxtil",
      specialty: "Fabricação de calçados esportivos e confecção",
    };
  }
  if (cnaeLower.includes("tubo") || cnaeLower.includes("plástic") || cnaeLower.includes("plastic")) {
    return {
      sector: "Indústria",
      segment: "Plásticos e Materiais para Construção",
      specialty: "Fabricação de tubos, conexões e metais sanitários",
    };
  }
  const matched = CORE_ECONOMIC_TAXONOMY.find((sec) => sec.legacyCompanySegment === segment);
  if (matched) {
    return {
      sector: matched.name,
      segment: matched.segments[0]?.name || segment,
      specialty: matched.segments[0]?.specialties[0]?.name,
    };
  }
  return { sector: "Serviços", segment };
}
