import { UFState, BrazilRegion, ContractType, WorkScheduleType, WorkShiftType, CompanySegment } from "../types";

export interface BrazilianStateMeta {
  uf: UFState;
  name: string;
  region: BrazilRegion;
  capital: string;
  capitalCoords: [number, number];
  majorCities: string[];
}

export const BRAZIL_STATES: BrazilianStateMeta[] = [
  // Norte
  { uf: "AC", name: "Acre", region: "Norte", capital: "Rio Branco", capitalCoords: [-67.8249, -9.9754], majorCities: ["Rio Branco", "Cruzeiro do Sul", "Sena Madureira"] },
  { uf: "AP", name: "Amapá", region: "Norte", capital: "Macapá", capitalCoords: [-51.0664, 0.0349], majorCities: ["Macapá", "Santana", "Laranjal do Jari"] },
  { uf: "AM", name: "Amazonas", region: "Norte", capital: "Manaus", capitalCoords: [-60.0217, -3.119], majorCities: ["Manaus", "Parintins", "Itacoatiara", "Manacapuru"] },
  { uf: "PA", name: "Pará", region: "Norte", capital: "Belém", capitalCoords: [-48.4902, -1.4558], majorCities: ["Belém", "Ananindeua", "Santarém", "Marabá", "Parauapebas"] },
  { uf: "RO", name: "Rondônia", region: "Norte", capital: "Porto Velho", capitalCoords: [-63.9004, -8.7612], majorCities: ["Porto Velho", "Ji-Paraná", "Ariquemes", "Vilhena"] },
  { uf: "RR", name: "Roraima", region: "Norte", capital: "Boa Vista", capitalCoords: [-60.6758, 2.8235], majorCities: ["Boa Vista", "Rorainópolis", "Caracaraí"] },
  { uf: "TO", name: "Tocantins", region: "Norte", capital: "Palmas", capitalCoords: [-48.3558, -10.2491], majorCities: ["Palmas", "Araguaína", "Gurupi"] },

  // Nordeste
  { uf: "AL", name: "Alagoas", region: "Nordeste", capital: "Maceió", capitalCoords: [-35.7353, -9.6658], majorCities: ["Maceió", "Arapiraca", "Rio Largo"] },
  { uf: "BA", name: "Bahia", region: "Nordeste", capital: "Salvador", capitalCoords: [-38.5014, -12.9714], majorCities: ["Salvador", "Feira de Santana", "Vitória da Conquista", "Camaçari", "Lauro de Freitas", "Itabuna", "Juazeiro", "Ilhéus"] },
  { uf: "CE", name: "Ceará", region: "Nordeste", capital: "Fortaleza", capitalCoords: [-38.5267, -3.7319], majorCities: ["Fortaleza", "Caucaia", "Juazeiro do Norte", "Maracanaú", "Sobral"] },
  { uf: "MA", name: "Maranhão", region: "Nordeste", capital: "São Luís", capitalCoords: [-44.3028, -2.5307], majorCities: ["São Luís", "Imperatriz", "São José de Ribamar", "Timon", "Caxias"] },
  { uf: "PB", name: "Paraíba", region: "Nordeste", capital: "João Pessoa", capitalCoords: [-34.845, -7.1195], majorCities: ["João Pessoa", "Campina Grande", "Santa Rita", "Patos"] },
  { uf: "PE", name: "Pernambuco", region: "Nordeste", capital: "Recife", capitalCoords: [-34.877, -8.0476], majorCities: ["Recife", "Jaboatão dos Guararapes", "Olinda", "Caruaru", "Petrolina", "Cabo de Santo Agostinho"] },
  { uf: "PI", name: "Piauí", region: "Nordeste", capital: "Teresina", capitalCoords: [-42.8019, -5.0892], majorCities: ["Teresina", "Parnaíba", "Picos", "Piripiri"] },
  { uf: "RN", name: "Rio Grande do Norte", region: "Nordeste", capital: "Natal", capitalCoords: [-35.2094, -5.7945], majorCities: ["Natal", "Mossoró", "Parnamirim", "São Gonçalo do Amarante"] },
  { uf: "SE", name: "Sergipe", region: "Nordeste", capital: "Aracaju", capitalCoords: [-37.0731, -10.9472], majorCities: ["Aracaju", "Nossa Senhora do Socorro", "Lagarto", "Itabaiana"] },

  // Centro-Oeste
  { uf: "DF", name: "Distrito Federal", region: "Centro-Oeste", capital: "Brasília", capitalCoords: [-47.8825, -15.7942], majorCities: ["Brasília", "Taguatinga", "Ceilândia", "Águas Claras"] },
  { uf: "GO", name: "Goiás", region: "Centro-Oeste", capital: "Goiânia", capitalCoords: [-49.2648, -16.6869], majorCities: ["Goiânia", "Aparecida de Goiânia", "Anápolis", "Rio Verde", "Catalão"] },
  { uf: "MT", name: "Mato Grosso", region: "Centro-Oeste", capital: "Cuiabá", capitalCoords: [-56.0979, -15.6014], majorCities: ["Cuiabá", "Várzea Grande", "Rondonópolis", "Sinop", "Lucas do Rio Verde"] },
  { uf: "MS", name: "Mato Grosso do Sul", region: "Centro-Oeste", capital: "Campo Grande", capitalCoords: [-54.6201, -20.4697], majorCities: ["Campo Grande", "Dourados", "Três Lagoas", "Corumbá"] },

  // Sudeste
  { uf: "ES", name: "Espírito Santo", region: "Sudeste", capital: "Vitória", capitalCoords: [-40.3128, -20.3155], majorCities: ["Vitória", "Vila Velha", "Serra", "Cariacica", "Cachoeiro de Itapemirim"] },
  { uf: "MG", name: "Minas Gerais", region: "Sudeste", capital: "Belo Horizonte", capitalCoords: [-43.9378, -19.9191], majorCities: ["Belo Horizonte", "Uberlândia", "Contagem", "Juiz de Fora", "Betim", "Montes Claros", "Uberaba", "Nova Lima"] },
  { uf: "RJ", name: "Rio de Janeiro", region: "Sudeste", capital: "Rio de Janeiro", capitalCoords: [-43.1729, -22.9068], majorCities: ["Rio de Janeiro", "São Gonçalo", "Duque de Caxias", "Nova Iguaçu", "Niterói", "Campos dos Goytacazes", "Macaé"] },
  { uf: "SP", name: "São Paulo", region: "Sudeste", capital: "São Paulo", capitalCoords: [-46.6333, -23.5505], majorCities: ["São Paulo", "Campinas", "Guarulhos", "São Bernardo do Campo", "Santo André", "Osasco", "São José dos Campos", "Ribeirão Preto", "Sorocaba", "Barueri", "Santos"] },

  // Sul
  { uf: "PR", name: "Paraná", region: "Sul", capital: "Curitiba", capitalCoords: [-49.2733, -25.4284], majorCities: ["Curitiba", "Londrina", "Maringá", "Ponta Grossa", "Cascavel", "São José dos Pinhais", "Foz do Iguaçu"] },
  { uf: "RS", name: "Rio Grande do Sul", region: "Sul", capital: "Porto Alegre", capitalCoords: [-51.2177, -30.0346], majorCities: ["Porto Alegre", "Caxias do Sul", "Canoas", "Pelotas", "Santa Maria", "Novo Hamburgo"] },
  { uf: "SC", name: "Santa Catarina", region: "Sul", capital: "Florianópolis", capitalCoords: [-48.5482, -27.5954], majorCities: ["Joinville", "Florianópolis", "Blumenau", "São José", "Itajaí", "Chapecó", "Jaraguá do Sul", "Criciúma"] },
];

export const ALL_UFS: UFState[] = BRAZIL_STATES.map((s) => s.uf);

export const BRAZIL_REGIONS: BrazilRegion[] = [
  "Sudeste",
  "Nordeste",
  "Sul",
  "Centro-Oeste",
  "Norte",
];

export const COMPANY_SEGMENTS: CompanySegment[] = [
  "Tecnologia",
  "Financeiro",
  "Logística",
  "Varejo & E-Commerce",
  "Saúde",
  "Indústria & Energia",
  "Serviços",
  "Educação",
  "Agronegócio",
  "Construção & Engenharia",
];

export const CONTRACT_TYPES: { value: ContractType; label: string }[] = [
  { value: "CLT", label: "CLT (Carteira Assinada)" },
  { value: "PJ", label: "PJ (Pessoa Jurídica)" },
  { value: "Estágio", label: "Estágio" },
  { value: "Jovem Aprendiz", label: "Jovem Aprendiz" },
  { value: "Temporário", label: "Temporário" },
  { value: "Cooperado", label: "Cooperado" },
];

export const WORK_SCHEDULES: { value: WorkScheduleType; label: string }[] = [
  { value: "5x2", label: "5x2 (Seg a Sex)" },
  { value: "6x1", label: "6x1 (1 folga semanal)" },
  { value: "12x36", label: "12x36 (Plantão)" },
  { value: "4x3", label: "4x3 (Semana reduzida)" },
  { value: "Flexível", label: "Flexível / Por entregas" },
];

export const WORK_SHIFTS: { value: WorkShiftType; label: string }[] = [
  { value: "Diurno / Comercial", label: "Diurno / Comercial" },
  { value: "1º Turno (Manhã)", label: "1º Turno (Manhã)" },
  { value: "2º Turno (Tarde)", label: "2º Turno (Tarde)" },
  { value: "3º Turno (Noite)", label: "3º Turno (Noite)" },
  { value: "Revezamento", label: "Revezamento de Turnos" },
  { value: "Flexível", label: "Flexível / Híbrido" },
];

export const WORK_DEPARTMENTS: string[] = [
  "Produção / Operações",
  "Fundição / Metalurgia",
  "Usinagem / Estamparia",
  "Logística & Almoxarifado",
  "Qualidade & Laboratório",
  "Manutenção Industrial",
  "Engenharia & Projetos",
  "Tecnologia / TI",
  "Comercial & Vendas",
  "Atendimento & Suporte",
  "Administrativo & RH",
  "Financeiro & Contábil",
  "Saúde & Assistencial",
  "Agronegócio / Campo",
  "Educação & Conteúdo",
];

export const IBGE_UF_CODE_MAP: Record<UFState, string> = {
  RO: "11",
  AC: "12",
  AM: "13",
  RR: "14",
  PA: "15",
  AP: "16",
  TO: "17",
  MA: "21",
  PI: "22",
  CE: "23",
  RN: "24",
  PB: "25",
  PE: "26",
  AL: "27",
  SE: "28",
  BA: "29",
  MG: "31",
  ES: "32",
  RJ: "33",
  SP: "35",
  PR: "41",
  SC: "42",
  RS: "43",
  MS: "50",
  MT: "51",
  GO: "52",
  DF: "53",
};

export const IBGE_CODE_TO_UF: Record<string, UFState> = Object.entries(
  IBGE_UF_CODE_MAP
).reduce((acc, [uf, code]) => {
  acc[code] = uf as UFState;
  return acc;
}, {} as Record<string, UFState>);

export const IBGE_REGION_CODES: Record<BrazilRegion, string> = {
  Norte: "1",
  Nordeste: "2",
  Sudeste: "3",
  Sul: "4",
  "Centro-Oeste": "5",
};

export interface BrazilState {
  uf: UFState;
  name: string;
  region: BrazilRegion;
  ibgeCode: string;
  capital: string;
  capitalCoords: [number, number];
  majorCities: string[];
}

export interface BrazilMunicipality {
  ibgeCode: string;
  name: string;
  uf: UFState;
  region?: BrazilRegion;
  mesoregion?: string;
  microregion?: string;
}

export interface CompanyLocation {
  uf: UFState;
  cityName: string;
  cityIbgeId?: string;
  region?: BrazilRegion;
  address?: string;
  neighborhood?: string;
  postalCode?: string;
  latitude?: number;
  longitude?: number;
}

export interface GeographicFilters {
  region?: BrazilRegion | "all" | "";
  uf?: UFState | "";
  cityIbgeId?: string;
  cityName?: string;
}

export interface IbgeCityRecord {
  id: string;
  nome: string;
}

const clientIbgeCache = new Map<string, string[]>();
const clientIbgeRecordsCache = new Map<string, IbgeCityRecord[]>();
const clientGeometryCache = new Map<string, any>();

export function normalizeGeographyText(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Valida códigos oficiais do IBGE (2 dígitos de UF ou 7 dígitos de município com prefixo de UF válido).
 */
export function isValidIbgeCode(
  rawCode?: string | null,
  kind?: "uf" | "municipality"
): boolean {
  const digits = String(rawCode || "").trim();
  if (!/^\d+$/.test(digits)) return false;

  if (kind === "uf") {
    return digits.length === 2 && Boolean(IBGE_CODE_TO_UF[digits]);
  }
  if (kind === "municipality") {
    return digits.length === 7 && Boolean(IBGE_CODE_TO_UF[digits.slice(0, 2)]);
  }
  if (digits.length === 2) {
    return Boolean(IBGE_CODE_TO_UF[digits]);
  }
  if (digits.length === 7) {
    return Boolean(IBGE_CODE_TO_UF[digits.slice(0, 2)]);
  }
  return false;
}

/**
 * Verifica correspondência territorial nacional (macrorregião IBGE, UF e município por código IBGE ou nome normalizado).
 */
export function matchesGeography(
  target: { state?: string; cityName?: string; cityIbgeId?: string },
  filters: GeographicFilters
): boolean {
  const targetUf = String(target.state || "").trim().toUpperCase();
  const stateMeta = targetUf ? getStateMeta(targetUf) : undefined;

  if (filters.region && filters.region !== "all") {
    if (!stateMeta || stateMeta.region !== filters.region) {
      return false;
    }
  }

  const filterUf = String(filters.uf || "").trim().toUpperCase();
  if (filterUf && targetUf !== filterUf) {
    return false;
  }

  const filterIbge = String(filters.cityIbgeId || "").trim();
  if (filterIbge) {
    if (target.cityIbgeId) {
      if (String(target.cityIbgeId).trim() !== filterIbge) {
        return false;
      }
    } else if (filters.cityName) {
      if (
        normalizeGeographyText(target.cityName) !==
        normalizeGeographyText(filters.cityName)
      ) {
        return false;
      }
    } else {
      return false;
    }
  } else if (filters.cityName && filters.cityName.trim()) {
    if (
      normalizeGeographyText(target.cityName) !==
      normalizeGeographyText(filters.cityName)
    ) {
      return false;
    }
  }

  return true;
}

export function getStateMeta(uf: string): BrazilState | undefined {
  const meta = BRAZIL_STATES.find((s) => s.uf === uf.toUpperCase());
  if (!meta) return undefined;
  return {
    ...meta,
    ibgeCode: IBGE_UF_CODE_MAP[meta.uf] || "",
  };
}

export function getFallbackCities(uf: string): string[] {
  const meta = getStateMeta(uf);
  return meta ? meta.majorCities : [];
}

export async function fetchCityRecordsByUF(uf: string): Promise<IbgeCityRecord[]> {
  const upper = uf.toUpperCase().trim();
  if (!upper) return [];

  if (clientIbgeRecordsCache.has(upper)) {
    return clientIbgeRecordsCache.get(upper)!;
  }

  const fallbackRecords: IbgeCityRecord[] = getFallbackCities(upper).map((nome) => ({
    id: "",
    nome,
  }));

  try {
    const res = await fetch(`/api/locations/${encodeURIComponent(upper)}`);
    if (!res.ok) return fallbackRecords;
    const data = await res.json();
    if (Array.isArray(data.cityRecords) && data.cityRecords.length > 0) {
      const records: IbgeCityRecord[] = data.cityRecords.map((item: any) => ({
        id: String(item.id || ""),
        nome: String(item.nome || "").trim(),
      }));
      clientIbgeRecordsCache.set(upper, records);
      clientIbgeCache.set(
        upper,
        records.map((r) => r.nome)
      );
      return records;
    }
    if (Array.isArray(data.cities) && data.cities.length > 0) {
      const records: IbgeCityRecord[] = data.cities.map((nome: string) => ({
        id: "",
        nome: String(nome).trim(),
      }));
      clientIbgeRecordsCache.set(upper, records);
      clientIbgeCache.set(upper, data.cities);
      return records;
    }
    return fallbackRecords;
  } catch {
    return fallbackRecords;
  }
}

export async function fetchCitiesByUF(uf: string): Promise<string[]> {
  const upper = uf.toUpperCase().trim();
  if (!upper) return [];

  if (clientIbgeCache.has(upper)) {
    return clientIbgeCache.get(upper)!;
  }

  const records = await fetchCityRecordsByUF(upper);
  return records.map((r) => r.nome);
}

export async function fetchUfMunicipalitiesGeoJson(uf: string): Promise<any | null> {
  const upper = uf.toUpperCase().trim();
  if (!upper) return null;
  if (clientGeometryCache.has(upper)) {
    return clientGeometryCache.get(upper);
  }
  try {
    const res = await fetch(`/api/locations/uf/${encodeURIComponent(upper)}/geometry`);
    if (!res.ok) return null;
    const geoJson = await res.json();
    if (geoJson && Array.isArray(geoJson.features)) {
      clientGeometryCache.set(upper, geoJson);
      return geoJson;
    }
    return null;
  } catch {
    return null;
  }
}

export function formatCNPJ(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 14);
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`;
  if (digits.length <= 12) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function isValidCNPJ(cnpj: string): boolean {
  const clean = cnpj.replace(/\D/g, "");
  if (clean.length !== 14 || /^(\d)\1+$/.test(clean)) return false;

  const calc = (base: string, weights: number[]) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += parseInt(base.charAt(i), 10) * weights[i];
    }
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };

  const d1 = calc(clean.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calc(clean.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d1 === parseInt(clean.charAt(12), 10) && d2 === parseInt(clean.charAt(13), 10);
}

export interface CnpjLookupResult {
  valid: boolean;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string;
  uf: UFState;
  municipio: string;
  cnaeDescricao: string;
  situacao: string;
}

export async function lookupCNPJ(cnpj: string): Promise<{ data?: CnpjLookupResult; error?: string }> {
  const clean = cnpj.replace(/\D/g, "");
  if (!isValidCNPJ(clean)) {
    return { error: "CNPJ inválido. Confira os 14 dígitos." };
  }
  try {
    const res = await fetch(`/api/cnpj/${clean}`);
    const payload = await res.json();
    if (!res.ok) {
      return { error: payload.error || "Não foi possível consultar este CNPJ." };
    }
    return { data: payload as CnpjLookupResult };
  } catch {
    return { error: "Erro de conexão ao consultar CNPJ." };
  }
}
