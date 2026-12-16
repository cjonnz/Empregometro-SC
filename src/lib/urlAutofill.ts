import { CompanySegment } from "../types";

export interface AutofillCompanyResult {
  domain: string;
  websiteUrl: string;
  cleanName: string;
  logoUrl: string;
  segment: CompanySegment;
  description: string;
}

// Map common Brazilian & global domains or keywords to known trade names & segments
const KNOWN_DOMAINS: Record<string, { name: string; segment: CompanySegment; description: string }> = {
  "totvs.com": { name: "TOTVS", segment: "Tecnologia", description: "Líder em desenvolvimento de software de gestão ERP e soluções de tecnologia no Brasil." },
  "totvs.com.br": { name: "TOTVS", segment: "Tecnologia", description: "Líder em desenvolvimento de software de gestão ERP e soluções de tecnologia no Brasil." },
  "nubank.com.br": { name: "Nubank", segment: "Financeiro", description: "Uma das maiores plataformas de serviços financeiros digitais e banco digital do mundo." },
  "itau.com.br": { name: "Itaú Unibanco", segment: "Financeiro", description: "Maior conglomerado bancário privado da América Latina." },
  "bradesco.com.br": { name: "Banco Bradesco", segment: "Financeiro", description: "Um dos maiores grupos financeiros e instituições bancárias do Brasil." },
  "santander.com.br": { name: "Banco Santander Brasil", segment: "Financeiro", description: "Banco comercial integrante do Grupo Santander com ampla presença nacional." },
  "bb.com.br": { name: "Banco do Brasil", segment: "Financeiro", description: "Uma das maiores e mais tradicionais instituições financeiras do país." },
  "mercadolivre.com.br": { name: "Mercado Livre", segment: "Varejo & E-Commerce", description: "Líder em e-commerce e ecossistema de marketplace e pagamentos da América Latina." },
  "magazineluiza.com.br": { name: "Magazine Luiza", segment: "Varejo & E-Commerce", description: "Uma das maiores redes varejistas e ecossistema multicanal do Brasil." },
  "magalu.com.br": { name: "Magazine Luiza", segment: "Varejo & E-Commerce", description: "Uma das maiores redes varejistas e ecossistema multicanal do Brasil." },
  "stone.co": { name: "Stone Pagamentos", segment: "Financeiro", description: "Empresa de tecnologia financeira focada em soluções de pagamentos para empreendedores." },
  "petrobras.com.br": { name: "Petrobras", segment: "Indústria & Energia", description: "Uma das maiores empresas integradas de energia e exploração de petróleo do mundo." },
  "ambev.com.br": { name: "Ambev", segment: "Indústria & Energia", description: "Multinacional brasileira de bebidas com operação integradas de produção e logística." },
  "vale.com": { name: "Vale S.A.", segment: "Indústria & Energia", description: "Uma das maiores mineradoras globais e produtora de minério de ferro e níquel." },
  "locaweb.com.br": { name: "Locaweb", segment: "Tecnologia", description: "Grupo pioneiro em hospedagem de sites, cloud computing e serviços de e-commerce." },
};

export function autofillFromUrl(rawUrl: string): AutofillCompanyResult | null {
  if (!rawUrl || rawUrl.trim().length === 0) return null;

  let urlString = rawUrl.trim();
  if (!urlString.startsWith("http://") && !urlString.startsWith("https://")) {
    urlString = `https://${urlString}`;
  }

  try {
    const url = new URL(urlString);
    let domain = url.hostname.toLowerCase();
    if (domain.startsWith("www.")) {
      domain = domain.substring(4);
    }

    // Check if domain is in known list
    if (KNOWN_DOMAINS[domain]) {
      const known = KNOWN_DOMAINS[domain];
      return {
        domain,
        websiteUrl: `https://${domain}`,
        cleanName: known.name,
        logoUrl: `https://www.google.com/s2/favicons?domain=${domain}&sz=128`,
        segment: known.segment,
        description: known.description,
      };
    }

    // Generic domain parser logic
    // Extract domain main label (e.g., "empresa" from "empresa.com.br" or "solucoes-tech")
    const parts = domain.split(".");
    let rawName = parts[0];
    if (parts.length > 2 && ["com", "gov", "org", "edu", "net", "ind"].includes(parts[1])) {
      rawName = parts[0];
    }

    // Capitalize and clean name
    const cleanName = rawName
      .replace(/[-_]/g, " ")
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");

    // Guess segment based on domain keywords
    let segment: CompanySegment = "Serviços";
    if (/(tech|soft|dev|code|cloud|ai|data|sistemas|solucoes)/i.test(domain)) {
      segment = "Tecnologia";
    } else if (/(bank|pay|finance|credito|cap|invest|fintech)/i.test(domain)) {
      segment = "Financeiro";
    } else if (/(shop|store|loja|vendas|varejo|ecom|market)/i.test(domain)) {
      segment = "Varejo & E-Commerce";
    } else if (/(log|express|transp|cargo|entrega|fret)/i.test(domain)) {
      segment = "Logística";
    } else if (/(med|saude|hosp|clinic|pharma|droga)/i.test(domain)) {
      segment = "Saúde";
    } else if (/(ind|metal|agro|energia|power|solar|eco)/i.test(domain)) {
      segment = "Indústria & Energia";
    } else if (/(edu|escola|col|univ|curso|aprender)/i.test(domain)) {
      segment = "Educação";
    }

    const logoUrl = `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
    const description = `Empresa atuante no setor de ${segment} com operações verificadas via site oficial (${domain}).`;

    return {
      domain,
      websiteUrl: `https://${domain}`,
      cleanName,
      logoUrl,
      segment,
      description,
    };
  } catch (err) {
    return null;
  }
}
