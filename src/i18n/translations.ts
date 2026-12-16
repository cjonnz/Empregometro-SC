export type Language = "pt" | "en" | "es";

export interface Translations {
  [key: string]: {
    pt: string;
    en: string;
    es: string;
  };
}

export const translations: Translations = {
  // Brand & Nav
  brandName: {
    pt: "EMPREGÔMETRO",
    en: "EMPREGÔMETRO",
    es: "EMPREGÔMETRO",
  },
  slogan: {
    pt: "Empregômetro — Onde a experiência vira conhecimento.",
    en: "Empregômetro — Where experience turns into knowledge.",
    es: "Empregômetro — Donde a experiencia se convierte en conocimiento.",
  },
  sloganShort: {
    pt: "Onde a experiência vira conhecimento",
    en: "Where experience turns into knowledge",
    es: "Donde a experiencia se convierte en conocimiento",
  },
  navHome: {
    pt: "Início",
    en: "Home",
    es: "Inicio",
  },
  navCompanies: {
    pt: "Empresas",
    en: "Companies",
    es: "Empresas",
  },
  navSalaries: {
    pt: "Salários",
    en: "Salaries",
    es: "Salarios",
  },
  navCompare: {
    pt: "Comparador",
    en: "Compare",
    es: "Comparar",
  },
  navInterviews: {
    pt: "Entrevistas",
    en: "Interviews",
    es: "Entrevistas",
  },
  navExplore: {
    pt: "Explorar",
    en: "Explore",
    es: "Explorar",
  },
  navFaq: {
    pt: "FAQ & Regras",
    en: "FAQ & Rules",
    es: "FAQ y Reglas",
  },
  navContact: {
    pt: "Fale Conosco",
    en: "Contact Us",
    es: "Contacto",
  },
  navAdmin: {
    pt: "Moderação",
    en: "Moderation",
    es: "Moderación",
  },
  
  // Actions & Buttons
  evaluateCompany: {
    pt: "Avaliar Empresa",
    en: "Rate Company",
    es: "Evaluar Empresa",
  },
  registerCompany: {
    pt: "Cadastrar Empresa",
    en: "Register Company",
    es: "Registrar Empresa",
  },
  login: {
    pt: "Entrar / Cadastrar",
    en: "Login / Register",
    es: "Iniciar Sesión / Registro",
  },
  logout: {
    pt: "Sair",
    en: "Logout",
    es: "Cerrar Sesión",
  },
  myProfile: {
    pt: "Meu Perfil",
    en: "My Profile",
    es: "Mi Perfil",
  },
  searchPlaceholder: {
    pt: "Busque por nome da empresa, cargo ou cidade...",
    en: "Search by company name, role, or city...",
    es: "Buscar por nombre de empresa, cargo o ciudad...",
  },
  filterByState: {
    pt: "Filtrar por Estado",
    en: "Filter by State",
    es: "Filtrar por Estado",
  },
  filterByCity: {
    pt: "Filtrar por Cidade",
    en: "Filter by City",
    es: "Filtrar por Ciudad",
  },
  filterBySegment: {
    pt: "Setor de Atuação",
    en: "Industry Segment",
    es: "Sector de Actividad",
  },
  allStates: {
    pt: "Todos os Estados (UF)",
    en: "All States",
    es: "Todos los Estados",
  },
  allCities: {
    pt: "Todas as Cidades",
    en: "All Cities",
    es: "Todas las Ciudades",
  },
  allSegments: {
    pt: "Todos os Setores",
    en: "All Segments",
    es: "Todos los Sectores",
  },
  
  // Hero Section
  heroTitle: {
    pt: "Conheça a realidade das empresas antes de aceitar uma proposta.",
    en: "Know the workplace reality before accepting a job offer.",
    es: "Conozca la realidad de las empresas antes de aceptar una propuesta.",
  },
  heroSubtitle: {
    pt: "A plataforma brasileira e 100% anônima onde trabalhadores compartilham avaliações reais sobre salários, ambiente de trabalho, benefícios e liderança.",
    en: "The 100% anonymous Brazilian platform where workers share authentic reviews on salary, workplace environment, benefits, and leadership.",
    es: "La plataforma brasileña y 100% anónima donde los trabajadores comparten evaluaciones reales sobre salarios, ambiente de trabajo, beneficios y liderazgo.",
  },
  anonymousBadge: {
    pt: "Avaliações 100% Anônimas e Protegidas por LGPD",
    en: "100% Anonymous Reviews Protected by LGPD",
    es: "Evaluaciones 100% Anónimas y Protegidas por LGPD",
  },

  // Ratings Categories
  ratingSalario: {
    pt: "Salário & Remuneração",
    en: "Salary & Compensation",
    es: "Salario y Remuneración",
  },
  ratingBeneficios: {
    pt: "Pacote de Benefícios",
    en: "Benefits Package",
    es: "Paquete de Beneficios",
  },
  ratingAmbiente: {
    pt: "Ambiente de Trabalho",
    en: "Workplace Environment",
    es: "Ambiente de Trabajo",
  },
  ratingLideranca: {
    pt: "Gestão & Liderança",
    en: "Management & Leadership",
    es: "Gestión y Liderazgo",
  },
  ratingCrescimento: {
    pt: "Oportunidades de Carreira",
    en: "Career Growth",
    es: "Oportunidades de Carrera",
  },
  ratingSeguranca: {
    pt: "Segurança no Trabalho",
    en: "Workplace Safety",
    es: "Seguridad Laboral",
  },
  ratingQualidadeVida: {
    pt: "Equilíbrio & Qualidade de Vida",
    en: "Work-Life Balance",
    es: "Equilibrio Vida-Trabajo",
  },

  // Stats
  statCompanies: {
    pt: "Empresas Mapeadas",
    en: "Mapped Companies",
    es: "Empresas Mapeadas",
  },
  statReviews: {
    pt: "Avaliações Reais",
    en: "Real Reviews",
    es: "Evaluaciones Reales",
  },
  statCities: {
    pt: "Cidades Brasileiras",
    en: "Brazilian Cities",
    es: "Ciudades Brasileñas",
  },
  statStates: {
    pt: "Estados & DF",
    en: "States & Federal District",
    es: "Estados y DF",
  },

  // Explore & Regions
  exploreTitle: {
    pt: "Mapeamento do Mercado de Trabalho Brasileiro",
    en: "Brazilian Labor Market Mapping",
    es: "Mapeo del Mercado de Trabajo Brasileño",
  },
  exploreSubtitle: {
    pt: "Navegue geograficamente por regiões, estados e cidades para descobrir onde estão as melhores oportunidades profissionais do Brasil.",
    en: "Browse geographically by region, state, and city to discover top career opportunities across Brazil.",
    es: "Navegue geográficamente por regiones, estados y ciudades para descubrir donde están las mejores oportunidades profesionales de Brasil.",
  },

  // Footer & Legal
  rightsReserved: {
    pt: "Todos os direitos reservados.",
    en: "All rights reserved.",
    es: "Todos los derechos reservados.",
  },
  privacyPolicy: {
    pt: "Política de Privacidade LGPD",
    en: "LGPD Privacy Policy",
    es: "Política de Privacidad LGPD",
  },
  termsOfUse: {
    pt: "Termos de Uso",
    en: "Terms of Use",
    es: "Términos de Uso",
  },
  conductCode: {
    pt: "Código de Conduta",
    en: "Code of Conduct",
    es: "Código de Conducta",
  },
  contactEmail: {
    pt: "Canal institucional direto na plataforma",
    en: "Direct institutional channel on the platform",
    es: "Canal institucional directo en la plataforma",
  },

  // Review & Card Labels
  anonymousLabel: {
    pt: "100% Anônimo",
    en: "100% Anonymous",
    es: "100% Anónimo",
  },
  currentEmployee: {
    pt: "Funcionário Atual",
    en: "Current Employee",
    es: "Empleado Actual",
  },
  exEmployee: {
    pt: "Ex-funcionário",
    en: "Former Employee",
    es: "Ex-empleado",
  },
  shortSalario: {
    pt: "Salário",
    en: "Salary",
    es: "Salario",
  },
  shortBeneficios: {
    pt: "Benefícios",
    en: "Benefits",
    es: "Beneficios",
  },
  shortAmbiente: {
    pt: "Ambiente",
    en: "Environment",
    es: "Ambiente",
  },
  shortLideranca: {
    pt: "Liderança",
    en: "Leadership",
    es: "Liderazgo",
  },
  shortCrescimento: {
    pt: "Crescimento",
    en: "Growth",
    es: "Crecimiento",
  },
  shortSeguranca: {
    pt: "Segurança",
    en: "Safety",
    es: "Seguridad",
  },
  prosLabel: {
    pt: "Pontos Positivos",
    en: "Pros",
    es: "Puntos Positivos",
  },
  consLabel: {
    pt: "Pontos de Atenção",
    en: "Cons",
    es: "Puntos de Atención",
  },
  wasHelpful: {
    pt: "Esta avaliação foi útil?",
    en: "Was this review helpful?",
    es: "¿Esta evaluación fue útil?",
  },
  helpful: {
    pt: "Útil",
    en: "Helpful",
    es: "Útil",
  },
  unhelpful: {
    pt: "Não Útil",
    en: "Not Helpful",
    es: "No Útil",
  },
  report: {
    pt: "Denunciar",
    en: "Report",
    es: "Denunciar",
  },
  viewDetails: {
    pt: "Ver detalhes e relatos",
    en: "View details and reviews",
    es: "Ver detalles y evaluaciones",
  },
  recommend: {
    pt: "recomendam",
    en: "recommend",
    es: "recomiendan",
  },
  reviewsCount: {
    pt: "avaliações",
    en: "reviews",
    es: "evaluaciones",
  },

  // Home Page Sections
  heroDescription: {
    pt: "Transparência profissional em todo o Brasil. Encontre avaliações reais de empresas e compartilhe sua experiência com total sigilo.",
    en: "Workplace transparency across Brazil. Find authentic company reviews and share your experience with complete confidentiality.",
    es: "Transparencia profesional en todo Brasil. Encuentre evaluaciones reales de empresas y comparta su experiencia con total confidencialidad.",
  },
  searchCompaniesBtn: {
    pt: "Buscar Empresas",
    en: "Search Companies",
    es: "Buscar Empresas",
  },
  selectState: {
    pt: "Selecione o Estado (UF)",
    en: "Select State",
    es: "Seleccione el Estado",
  },
  chooseStateFirst: {
    pt: "Escolha um Estado primeiro",
    en: "Choose a State first",
    es: "Elija un Estado primero",
  },
  mostSearchedTitle: {
    pt: "Empresas Mais Pesquisadas",
    en: "Most Searched Companies",
    es: "Empresas Más Buscadas",
  },
  mostSearchedSubtitle: {
    pt: "Organizações com maior volume de buscas e relatos no país",
    en: "Organizations with highest search and report volume in the country",
    es: "Organizaciones con mayor volumen de búsquedas y relatos en el país",
  },
  topRatedTitle: {
    pt: "Empresas Mais Bem Avaliadas",
    en: "Top Rated Companies",
    es: "Empresas Mejor Evaluadas",
  },
  topRatedSubtitle: {
    pt: "Pontuações de destaque em remuneração, cultura e qualidade de vida",
    en: "Top scores in compensation, workplace culture, and quality of life",
    es: "Destacadas calificaciones en remuneración, cultura y calidad de vida",
  },
  mappingStatesTitle: {
    pt: "Mapeamento por Estados",
    en: "Mapping by States",
    es: "Mapeo por Estados",
  },
  mappingStatesSubtitle: {
    pt: "Navegue pelas empresas das principais regiões do Brasil",
    en: "Browse companies across major regions of Brazil",
    es: "Navegue por las empresas de las principales regiones de Brasil",
  },
  latestReviewsTitle: {
    pt: "Últimas Avaliações Publicadas",
    en: "Latest Published Reviews",
    es: "Últimas Evaluaciones Publicadas",
  },
  latestReviewsSubtitle: {
    pt: "Depoimentos recentes compartilhados por trabalhadores brasileiros",
    en: "Recent testimonials shared by Brazilian workers",
    es: "Testimonios recientes compartidos por trabajadores brasileños",
  },
  viewFullList: {
    pt: "Ver Lista Completa",
    en: "View Full List",
    es: "Ver Lista Completa",
  },
  viewRanking: {
    pt: "Ver Ranking",
    en: "View Ranking",
    es: "Ver Ranking",
  },
  ctaTitle: {
    pt: "Já trabalhou em alguma empresa brasileira?",
    en: "Have you worked at a Brazilian company?",
    es: "¿Has trabajado en alguna empresa brasileña?",
  },
  ctaSubtitle: {
    pt: "Compartilhe sua experiência real. Suas informações pessoais são mantidas em sigilo absoluto e você ajuda a transformar a transparência no trabalho.",
    en: "Share your authentic experience. Your personal information is kept strictly confidential, helping transform workplace transparency.",
    es: "Comparta su experiencia real. Sus datos personales se mantienen en estricto sigilo, ayudando a transformar la transparencia laboral.",
  },
  rateMyCompany: {
    pt: "Avaliar Minha Empresa",
    en: "Rate My Company",
    es: "Evaluar Mi Empresa",
  },
  anonymousTrustNote: {
    pt: "🔒 Avaliações 100% anônimas. Proteção total de dados para todos os trabalhadores.",
    en: "🔒 100% anonymous reviews. Total data protection for all workers.",
    es: "🔒 Evaluaciones 100% anónimas. Protección total de datos para todos los trabajadores.",
  },
};
