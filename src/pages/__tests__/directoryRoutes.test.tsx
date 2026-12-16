import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "../../context/ThemeContext";
import { LanguageProvider } from "../../context/LanguageContext";
import { BusinessGroupPage } from "../BusinessGroupPage";
import { EstablishmentDetailPage } from "../EstablishmentDetailPage";
import { Header } from "../../components/Header";
import { buildNationalDirectoryCatalog } from "../../lib/directoryService";
import { searchNationalDirectory } from "../../lib/directorySearch";
import { INITIAL_COMPANIES } from "../../data/initialData";

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    currentUser: null,
    logout: vi.fn(),
    openAuthModal: vi.fn(),
    showToast: vi.fn(),
  }),
}));

vi.mock("react-helmet-async", () => ({
  Helmet: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);

function renderRoute(initialEntry: string, element: React.ReactElement) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <ThemeProvider>
        <LanguageProvider>{element}</LanguageProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe("Stage 3 — Business Group Profile, Unit Page, Categorized Search & Sibling Navigation", () => {
  it("performs categorized search across Groups, Companies, Brands, Establishments and Cities", () => {
    const dassRes = searchNationalDirectory(dataset, "Dass");
    expect(dassRes.groups.some((g) => g.id === "grp-dass")).toBe(true);
    expect(dassRes.companies.some((c) => c.businessGroupId === "grp-dass")).toBe(true);
    expect(dassRes.establishments.some((e) => e.establishment.businessGroupId === "grp-dass")).toBe(true);

    const consulRes = searchNationalDirectory(dataset, "Consul");
    expect(consulRes.brands.some((b) => b.brand.name === "Consul" && b.group?.id === "grp-whirlpool")).toBe(true);

    const sajRes = searchNationalDirectory(dataset, "Santo Antônio de Jesus");
    expect(sajRes.cities.some((c) => c.state === "BA" && c.city.includes("Santo Antônio"))).toBe(true);

    const noFalsePositive = searchNationalDirectory(dataset, "xyzempresa999inexistente");
    expect(noFalsePositive.totalCount).toBe(0);
  });

  it("renders Header global categorized autocomplete dropdown and separates categories", () => {
    renderRoute(
      "/",
      <Header
        companies={dataset.companies}
        directoryDataset={dataset}
        onOpenNewReview={vi.fn()}
        onOpenNewCompany={vi.fn()}
      />
    );

    const input = screen.getByRole("searchbox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "Whirlpool" } });

    const listbox = screen.getByRole("listbox", { name: /Resultados categorizados/i });
    expect(within(listbox).getByText("Grupos empresariais")).toBeInTheDocument();
    expect(within(listbox).getByText("Empresas")).toBeInTheDocument();
    expect(within(listbox).getByText("Unidades e estabelecimentos")).toBeInTheDocument();
  });

  it("renders Grupo Dass national profile with automatic metrics, historical separation, and interactive tabs", () => {
    renderRoute(
      "/grupo/grupo-dass",
      <Routes>
        <Route path="/grupo/:slug" element={<BusinessGroupPage dataset={dataset} />} />
      </Routes>
    );

    expect(screen.getByRole("heading", { level: 1, name: "Grupo Dass" })).toBeInTheDocument();
    // Ivoti histórica/pendente deve aparecer separadamente sem inflar as ativas
    expect(screen.getByText(/pendente\(s\) de confirmação/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Unidades/i }));
    expect(screen.getByText("Unidade Industrial Santo Antônio de Jesus")).toBeInTheDocument();
    expect(screen.getByText("Unidade Corporativa e Técnica Saudades")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Marcas/i }));
    expect(screen.getByText("Fila")).toBeInTheDocument();
    expect(screen.getByText("Umbro")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Mapa$/i }));
    expect(screen.getByRole("img", { name: /Mapa das unidades georreferenciadas de Grupo Dass/i })).toBeInTheDocument();
  });

  it("distinguishes own units from franchises on Grupo Boticário", () => {
    renderRoute(
      "/grupo/grupo-boticario?aba=unidades",
      <Routes>
        <Route path="/grupo/:slug" element={<BusinessGroupPage dataset={dataset} />} />
      </Routes>
    );

    expect(screen.getByText("Complexo Industrial e Centro de Pesquisa São José dos Pinhais")).toBeInTheDocument();
    expect(screen.getByText("Loja Franqueada O Boticário — Centro Joinville")).toBeInTheDocument();
    expect(screen.getAllByText(/Unidade própria/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Franquia/i).length).toBeGreaterThan(0);
  });

  it("renders Whirlpool Joinville unit page with multi-activity section and Outras unidades deste grupo navigation", () => {
    renderRoute(
      "/unidade/est-whirlpool-joinville-fabrica",
      <Routes>
        <Route path="/unidade/:id" element={<EstablishmentDetailPage dataset={dataset} />} />
      </Routes>
    );

    expect(screen.getByRole("heading", { level: 1, name: "Unidade Fabril Joinville" })).toBeInTheDocument();
    expect(screen.getByText("O que esta unidade faz?")).toBeInTheDocument();
    expect(screen.getByText("Fabricação e montagem de eletrodomésticos")).toBeInTheDocument();
    expect(screen.getByText("Armazenamento e logística interna")).toBeInTheDocument();
    expect(screen.getByText("Engenharia de produto e laboratórios")).toBeInTheDocument();
    expect(screen.getByText("Localização exata confirmada")).toBeInTheDocument();

    // Navegação direta para outras unidades do mesmo grupo
    expect(screen.getAllByText("Outras unidades deste grupo").length).toBeGreaterThan(0);
    expect(screen.getByText("Unidade Fabril Rio Claro")).toBeInTheDocument();
    expect(screen.getByText("Unidade Fabril Manaus")).toBeInTheDocument();
  });

  it("explicitly marks Canindé unit as pending address and coordinates without fabricating data", () => {
    renderRoute(
      "/unidade/est-dass-caninde",
      <Routes>
        <Route path="/unidade/:id" element={<EstablishmentDetailPage dataset={dataset} />} />
      </Routes>
    );

    expect(screen.getByRole("heading", { level: 1, name: "Unidade Canindé" })).toBeInTheDocument();
    expect(screen.getByText("Localização no mapa pendente")).toBeInTheDocument();
    expect(screen.getByText("Endereço detalhado em verificação")).toBeInTheDocument();
    expect(screen.getByText("Coordenadas geográficas pendentes")).toBeInTheDocument();
  });
});
