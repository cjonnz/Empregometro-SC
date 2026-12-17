import { describe, it, expect, vi, beforeEach } from "vitest";

const getDocsMock = vi.fn();

vi.mock("firebase/firestore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("firebase/firestore")>();
  return {
    ...actual,
    query: (target: any, ...constraints: any[]) => ({ target, constraints }) as any,
    startAfter: (...args: any[]) => ({ type: "startAfter", args }) as any,
    getDocs: (...args: any[]) => getDocsMock(...args),
    getDocFromServer: vi.fn().mockResolvedValue({ exists: () => false }),
  };
});

describe("Firestore cursor pagination helpers (limit pageSize + 1)", () => {
  beforeEach(() => {
    getDocsMock.mockReset();
  });

  it("correctly computes hasMore when total docs > pageSize and slices cursor boundary without spurious trailing empty page", async () => {
    const { fetchCompaniesPage } = await import("../firebase");

    const makeSnapDocs = (ids: string[]) =>
      ids.map((id) => ({
        id,
        data: () => ({
          name: `Empresa ${id}`,
          slug: `empresa-${id}`,
          state: "SP",
          cityName: "São Paulo",
          segment: "Tecnologia",
          description: "Descrição de teste suficientemente longa.",
          status: "approved",
          createdAt: "2026-01-01T00:00:00.000Z",
        }),
      }));

    // Page 1 returns pageSize + 1 = 3 docs -> hasMore = true, items = 2
    getDocsMock.mockResolvedValueOnce({
      docs: makeSnapDocs(["c1", "c2", "c3"]),
    });

    const page1 = await fetchCompaniesPage({ pageSize: 2, statusFilter: "approved" });
    expect(page1.items.map((c) => c.id)).toEqual(["c1", "c2"]);
    expect(page1.hasMore).toBe(true);
    expect(page1.lastCursor?.id).toBe("c2");

    // Page 2 returns exactly pageSize = 2 docs -> hasMore = false (no spurious page 3 request!)
    getDocsMock.mockResolvedValueOnce({
      docs: makeSnapDocs(["c3", "c4"]),
    });

    const page2 = await fetchCompaniesPage({
      pageSize: 2,
      cursor: page1.lastCursor,
      statusFilter: "approved",
    });
    expect(page2.items.map((c) => c.id)).toEqual(["c3", "c4"]);
    expect(page2.hasMore).toBe(false);
    expect(page2.lastCursor?.id).toBe("c4");
  });

  it("paginates reviews, salaries, and interviews cleanly preserving ordering and hasMore flags", async () => {
    const { fetchReviewsPage, fetchSalariesPage, fetchInterviewsPage } = await import(
      "../firebase"
    );

    getDocsMock.mockResolvedValueOnce({
      docs: [
        {
          id: "rev-1",
          data: () => ({
            companyId: "c1",
            companyName: "Empresa 1",
            authorUid: "u1",
            generalRating: 4,
            categoryRatings: {
              salario: 4,
              beneficios: 4,
              ambiente: 4,
              lideranca: 4,
              crescimento: 4,
              seguranca: 4,
            },
            title: "Relato 1",
            pros: "Bons benefícios e clima agradável",
            cons: "Plano de carreira lento",
            status: "approved",
            createdAt: "2026-02-01T00:00:00.000Z",
          }),
        },
      ],
    });
    const revPage = await fetchReviewsPage({ pageSize: 5 });
    expect(revPage.items).toHaveLength(1);
    expect(revPage.hasMore).toBe(false);

    getDocsMock.mockResolvedValueOnce({
      docs: [
        {
          id: "sal-1",
          data: () => ({
            companyId: "c1",
            companyName: "Empresa 1",
            role: "Analista",
            seniority: "Pleno",
            contractType: "CLT",
            monthlySalary: 6500,
            city: "Curitiba",
            state: "PR",
            workModel: "Híbrido",
            status: "approved",
            createdAt: "2026-02-01T00:00:00.000Z",
          }),
        },
        {
          id: "sal-2",
          data: () => ({
            companyId: "c1",
            companyName: "Empresa 1",
            role: "Engenheiro",
            seniority: "Sênior",
            contractType: "CLT",
            monthlySalary: 11000,
            city: "Curitiba",
            state: "PR",
            workModel: "Remoto",
            status: "approved",
            createdAt: "2026-01-15T00:00:00.000Z",
          }),
        },
      ],
    });
    const salPage = await fetchSalariesPage({ pageSize: 1 });
    expect(salPage.items).toHaveLength(1);
    expect(salPage.hasMore).toBe(true);

    getDocsMock.mockResolvedValueOnce({
      docs: [
        {
          id: "int-1",
          data: () => ({
            companyId: "c1",
            companyName: "Empresa 1",
            role: "Técnico",
            experience: "Positiva",
            difficulty: "Médio",
            gotOffer: "Recebeu e aceitou",
            durationWeeks: 2,
            stages: ["RH", "Técnica"],
            questionsAsked: ["Como resolve conflitos?"],
            advice: "Revise segurança operacional.",
            status: "approved",
            createdAt: "2026-02-01T00:00:00.000Z",
          }),
        },
      ],
    });
    const intPage = await fetchInterviewsPage({ pageSize: 5 });
    expect(intPage.items).toHaveLength(1);
    expect(intPage.hasMore).toBe(false);
  });
});
