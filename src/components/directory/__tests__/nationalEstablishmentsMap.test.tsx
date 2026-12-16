import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { ThemeProvider } from "../../../context/ThemeContext";
import { LanguageProvider } from "../../../context/LanguageContext";
import { NationalEstablishmentsMap } from "../NationalEstablishmentsMap";
import { ExplorePage } from "../../../pages/ExplorePage";
import { buildNationalDirectoryCatalog } from "../../../lib/directoryService";
import {
  clusterProjectedEstablishments,
  filterDirectoryEstablishments,
} from "../../../lib/directorySearch";
import { INITIAL_COMPANIES } from "../../../data/initialData";

vi.mock("../../../context/AuthContext", () => ({
  useAuth: () => ({
    currentUser: null,
    openAuthModal: vi.fn(),
    showToast: vi.fn(),
  }),
}));

vi.mock("react-helmet-async", () => ({
  Helmet: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("../../../components/BrazilMapExplorer", () => ({
  BrazilMapExplorer: () => <div data-testid="territory-map-explorer" />,
}));

const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);

describe("Stage 4 — National Establishments Map, Multi-Criteria Filters, Clustering & Centering", () => {
  it("Teste 5: filters Joinville/SC establishments across Indústria, Comércio and Logística without phantom items", () => {
    const jvlAll = filterDirectoryEstablishments(dataset, {
      state: "SC",
      city: "Joinville",
    });
    expect(jvlAll.establishments.length).toBeGreaterThanOrEqual(4);
    expect(
      jvlAll.establishments.some((e) => e.establishment.id === "est-whirlpool-joinville-fabrica")
    ).toBe(true);

    const jvlIndustrial = filterDirectoryEstablishments(dataset, {
      state: "SC",
      city: "Joinville",
      categoryGroup: "industrial",
    });
    expect(jvlIndustrial.establishments.length).toBeGreaterThan(0);
    expect(
      jvlIndustrial.establishments.every((e) => e.establishment.categoryGroup === "industrial")
    ).toBe(true);

    const jvlComercial = filterDirectoryEstablishments(dataset, {
      state: "SC",
      city: "Joinville",
      categoryGroup: "comercial",
    });
    expect(jvlComercial.establishments.length).toBeGreaterThan(0);
    expect(
      jvlComercial.establishments.some((e) => e.establishment.id === "est-boticario-franquia-joinville")
    ).toBe(true);

    const jvlLogistica = filterDirectoryEstablishments(dataset, {
      state: "SC",
      city: "Joinville",
      categoryGroup: "logistica",
    });
    expect(
      jvlLogistica.establishments.every((e) => e.establishment.categoryGroup === "logistica")
    ).toBe(true);
  });

  it("Teste 7 & Teste 8: isolates pending-coordinate units from geocoded pins and hides closed historical units by default", () => {
    const baseDataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const closedId = "est-test-closed-unit";
    const extendedDataset = {
      ...baseDataset,
      establishments: [
        ...baseDataset.establishments,
        {
          ...baseDataset.establishments[0],
          id: closedId,
          slug: "unidade-encerrada-teste",
          unitName: "Unidade Histórica Encerrada Teste",
          operationalStatus: "encerrado" as const,
          closedAt: "2024-05-01",
        },
      ],
    };

    const activeView = filterDirectoryEstablishments(extendedDataset, {
      includeHistorical: false,
    });
    expect(activeView.establishments.some((e) => e.establishment.id === closedId)).toBe(false);
    expect(activeView.historicalHiddenCount).toBeGreaterThanOrEqual(1);

    // Canindé tem endereço/coordenadas pendentes e nunca deve entrar em geocodedEstablishments
    expect(
      activeView.pendingLocationEstablishments.some(
        (e) => e.establishment.id === "est-dass-caninde"
      )
    ).toBe(true);
    expect(
      activeView.geocodedEstablishments.some(
        (e) => e.establishment.id === "est-dass-caninde"
      )
    ).toBe(false);

    const withHistoryView = filterDirectoryEstablishments(extendedDataset, {
      includeHistorical: true,
    });
    expect(withHistoryView.establishments.some((e) => e.establishment.id === closedId)).toBe(true);
  });

  it("clusters nearby markers when zoomed out and splits them cleanly when clustering is disabled", () => {
    const jvlPoints = filterDirectoryEstablishments(dataset, {
      state: "SC",
      city: "Joinville",
    })
      .geocodedEstablishments.slice(0, 3)
      .map((entry, idx) => ({
        entry,
        x: 300 + idx * 3,
        y: 300 + idx * 2,
        lng: entry.establishment.coordinates!.lng,
        lat: entry.establishment.coordinates!.lat,
      }));

    const clustered = clusterProjectedEstablishments(jvlPoints, 20, false);
    expect(clustered.length).toBe(1);
    expect(clustered[0].kind).toBe("cluster");
    if (clustered[0].kind === "cluster") {
      expect(clustered[0].entries.length).toBe(jvlPoints.length);
    }

    const unclustered = clusterProjectedEstablishments(jvlPoints, 20, true);
    expect(unclustered.length).toBe(jvlPoints.length);
    expect(unclustered.every((i) => i.kind === "single")).toBe(true);
  });

  it("Teste 6: filters NationalEstablishmentsMap by BusinessGroup, centers map on list click, and links to unit profile", () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <NationalEstablishmentsMap dataset={dataset} />
        </ThemeProvider>
      </MemoryRouter>
    );

    const groupSelect = screen.getByLabelText(/Filtrar por grupo empresarial/i);
    fireEvent.change(groupSelect, { target: { value: "grp-dass" } });

    const aside = screen.getByLabelText(/Unidades filtradas no mapa nacional/i);
    expect(within(aside).getByText("Unidade Industrial Santo Antônio de Jesus")).toBeInTheDocument();
    expect(within(aside).getByText("Unidade Corporativa e Técnica Saudades")).toBeInTheDocument();
    expect(within(aside).queryByText("Unidade Fabril Joinville")).not.toBeInTheDocument();

    // Selecionar unidade na lista centraliza o mapa nas coordenadas reais dela
    fireEvent.click(within(aside).getByText("Unidade Industrial Santo Antônio de Jesus"));

    const mapSvg = screen.getByRole("img", {
      name: /Mapa nacional interativo de estabelecimentos empresariais do Brasil/i,
    });
    expect(Number(mapSvg.getAttribute("data-center-lat"))).toBeCloseTo(-12.9689, 2);
    expect(Number(mapSvg.getAttribute("data-center-lng"))).toBeCloseTo(-39.2611, 2);
    expect(Number(mapSvg.getAttribute("data-zoom"))).toBeGreaterThan(2);

    const selectedCard = screen.getByTestId("selected-establishment-card");
    const openLink = within(selectedCard).getByRole("link", {
      name: /Abrir página da unidade/i,
    });
    expect(openLink).toHaveAttribute(
      "href",
      "/unidade/grupo-dass-unidade-industrial-santo-antonio-de-jesus-ba"
    );
  });

  it("renders ExplorePage with mode switcher between National Establishments Map and 27-UF Territory Map", () => {
    render(
      <MemoryRouter initialEntries={["/explorar?grupo=grp-boticario"]}>
        <ThemeProvider>
          <LanguageProvider>
            <ExplorePage
              companies={dataset.companies}
              directoryDataset={dataset}
              onSelectCompany={vi.fn()}
              onNavigateToSearch={vi.fn()}
            />
          </LanguageProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    // Inicia no mapa nacional de unidades pré-filtrado para Grupo Boticário
    expect(
      screen.getByRole("heading", { name: /Mapa Nacional de Unidades & Grupos Empresariais/i })
    ).toBeInTheDocument();
    const aside = screen.getByLabelText(/Unidades filtradas no mapa nacional/i);
    expect(
      within(aside).getByText("Loja Franqueada O Boticário — Centro Joinville")
    ).toBeInTheDocument();

    // Alternar para Lista completa (§21.1)
    fireEvent.click(screen.getByRole("button", { name: /^Lista$/i }));
    expect(screen.getByText(/Grupos empresariais correspondentes/i)).toBeInTheDocument();

    // Alternar para modo Território IBGE 27 UFs preserva funcionamento clássico
    fireEvent.click(screen.getByRole("tab", { name: /Território IBGE e Avaliações/i }));
    expect(screen.getByTestId("territory-map-explorer")).toBeInTheDocument();
  });
});
