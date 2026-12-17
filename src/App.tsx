import React, { useState, useEffect, useCallback, useMemo, lazy, Suspense } from "react";
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
  useLocation,
} from "react-router-dom";
import type { QueryDocumentSnapshot, DocumentData } from "firebase/firestore";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { LanguageProvider } from "./context/LanguageContext";
import { ThemeProvider } from "./context/ThemeContext";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import { ToastContainer } from "./components/ToastContainer";
import { NewReviewModal } from "./components/NewReviewModal";
import { ReportModal } from "./components/ReportModal";
import { AuthModal } from "./components/AuthModal";
import { NewCompanyModal } from "./components/NewCompanyModal";
import { LgpdBanner } from "./components/LgpdBanner";
import { TermsPrivacyModal } from "./components/TermsPrivacyModal";
import { MissingIndexAdminPrompt } from "./components/MissingIndexAdminPrompt";
import { InspectionGuard } from "./components/InspectionGuard";

import { HomePage } from "./pages/HomePage";

const CompaniesPage = lazy(() =>
  import("./pages/CompaniesPage").then((m) => ({ default: m.CompaniesPage }))
);
const SalariesPage = lazy(() =>
  import("./pages/SalariesPage").then((m) => ({ default: m.SalariesPage }))
);
const CompareCompaniesPage = lazy(() =>
  import("./pages/CompareCompaniesPage").then((m) => ({ default: m.CompareCompaniesPage }))
);
const InterviewsPage = lazy(() =>
  import("./pages/InterviewsPage").then((m) => ({ default: m.InterviewsPage }))
);
const ExplorePage = lazy(() =>
  import("./pages/ExplorePage").then((m) => ({ default: m.ExplorePage }))
);
const CompanyDetailPage = lazy(() =>
  import("./pages/CompanyDetailPage").then((m) => ({ default: m.CompanyDetailPage }))
);
const FaqPage = lazy(() =>
  import("./pages/FaqPage").then((m) => ({ default: m.FaqPage }))
);
const ContactPage = lazy(() =>
  import("./pages/ContactPage").then((m) => ({ default: m.ContactPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import("./pages/PrivacyPolicyPage").then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsOfUsePage = lazy(() =>
  import("./pages/TermsOfUsePage").then((m) => ({ default: m.TermsOfUsePage }))
);
const AboutPage = lazy(() =>
  import("./pages/AboutPage").then((m) => ({ default: m.AboutPage }))
);
const ProfilePage = lazy(() =>
  import("./pages/ProfilePage").then((m) => ({ default: m.ProfilePage }))
);
const AdminPage = lazy(() =>
  import("./pages/AdminPage").then((m) => ({ default: m.AdminPage }))
);
const NotFoundPage = lazy(() =>
  import("./pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage }))
);
const BusinessGroupPage = lazy(() =>
  import("./pages/BusinessGroupPage").then((m) => ({ default: m.BusinessGroupPage }))
);
const BrandProfilePage = lazy(() =>
  import("./pages/BrandProfilePage").then((m) => ({ default: m.BrandProfilePage }))
);
const EstablishmentDetailPage = lazy(() =>
  import("./pages/EstablishmentDetailPage").then((m) => ({ default: m.EstablishmentDetailPage }))
);

import {
  HomePageSkeleton,
  CompanyGridSkeleton,
  ExplorePageSkeleton,
  CompanyDetailSkeleton,
} from "./components/Skeletons";

import {
  fetchAllCompanies,
  fetchCompaniesPage,
  fetchCompanyBySlugOrId,
  fetchOwnCompanies,
  fetchAllReviews,
  fetchReviewsPage,
  fetchAllReviewReplies,
  fetchAllSalaries,
  fetchSalariesPage,
  fetchAllInterviews,
  fetchInterviewsPage,
  fetchNationalDirectoryRecords,
  enrichCompaniesWithLiveReviews,
} from "./lib/firebase";
import { buildNationalDirectoryCatalog } from "./lib/directoryService";
import {
  resolveCompanyBySlugOrId,
  normalizeLocationName,
  slugifyCompanyName,
} from "./lib/companyMetrics";
import { buildContributorIndex, type ContributorIndex } from "./lib/contributorBadges";
import {
  INITIAL_COMPANIES,
  INITIAL_REVIEWS,
  INITIAL_REVIEW_REPLIES,
  INITIAL_SALARIES,
  INITIAL_INTERVIEWS,
} from "./data/initialData";
import {
  REMOVED_FICTIONAL_COMPANY_IDS,
  enrichCompanyWithJoinvilleDossier,
} from "./data/joinvilleResearch";
import {
  Company,
  NationalDirectoryDataset,
  Review,
  ReviewReply,
  SearchFilters,
  SalaryReport,
  InterviewReport,
  PlatformStats,
} from "./types";

function mergeCatalogById<T extends { id: string }>(
  firestoreItems: T[],
  seedItems: T[],
  dedupeKey?: (item: T) => string | null
): T[] {
  const byId = new Map<string, T>();
  const seenKeys = new Set<string>();

  for (const item of firestoreItems) {
    byId.set(item.id, item);
    if (dedupeKey) {
      const k = dedupeKey(item);
      if (k) seenKeys.add(k);
    }
  }

  for (const seed of seedItems) {
    if (byId.has(seed.id)) continue;
    if (dedupeKey) {
      const k = dedupeKey(seed);
      if (k && seenKeys.has(k)) continue;
    }
    byId.set(seed.id, seed);
  }

  return Array.from(byId.values());
}
import { ErrorBoundary } from "./components/ErrorBoundary";

interface CompanyDetailRouteProps {
  companies: Company[];
  directoryDataset: NationalDirectoryDataset;
  reviews: Review[];
  repliesByReviewId: Map<string, ReviewReply[]>;
  contributorIndex: ContributorIndex;
  salaries: SalaryReport[];
  interviews: InterviewReport[];
  isLoading: boolean;
  onSelectCompany: (companyId: string) => void;
  onOpenNewReviewForCompany: (
    companyId: string,
    initialTab?: "review" | "salary" | "interview"
  ) => void;
  onOpenReportModal: (review: Review) => void;
  onNavigateToCompare: (companyId: string) => void;
  onRefreshData: () => void;
  onReplyAdded: (reply: ReviewReply) => void;
  onReplyDeleted: (replyId: string) => void;
  onReviewUpdated: (updated: Review) => void;
}

const CompanyDetailRoute: React.FC<CompanyDetailRouteProps> = ({
  companies,
  directoryDataset,
  reviews,
  repliesByReviewId,
  contributorIndex,
  salaries,
  interviews,
  isLoading,
  onSelectCompany,
  onOpenNewReviewForCompany,
  onOpenReportModal,
  onNavigateToCompare,
  onRefreshData,
  onReplyAdded,
  onReplyDeleted,
  onReviewUpdated,
}) => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [onDemandCompany, setOnDemandCompany] = useState<Company | null>(null);
  const [onDemandReviews, setOnDemandReviews] = useState<Review[]>([]);
  const [onDemandSalaries, setOnDemandSalaries] = useState<SalaryReport[]>([]);
  const [onDemandInterviews, setOnDemandInterviews] = useState<InterviewReport[]>([]);
  const [resolvingOnDemand, setResolvingOnDemand] = useState<boolean>(false);

  const inMemoryResolved = slug ? resolveCompanyBySlugOrId(companies, slug) : undefined;

  useEffect(() => {
    let active = true;
    if (!slug || inMemoryResolved || isLoading) {
      setOnDemandCompany(null);
      setResolvingOnDemand(false);
      return;
    }

    setResolvingOnDemand(true);
    fetchCompanyBySlugOrId(slug)
      .then(async (found) => {
        if (!active) return;
        setOnDemandCompany(found);
        if (found) {
          const [revPage, salPage, intPage] = await Promise.all([
            fetchReviewsPage({ companyId: found.id, pageSize: 50, statusFilter: "approved" }).catch(
              () => ({ items: [] as Review[] })
            ),
            fetchSalariesPage({ companyId: found.id, pageSize: 50, statusFilter: "approved" }).catch(
              () => ({ items: [] as SalaryReport[] })
            ),
            fetchInterviewsPage({ companyId: found.id, pageSize: 50, statusFilter: "approved" }).catch(
              () => ({ items: [] as InterviewReport[] })
            ),
          ]);
          if (!active) return;
          setOnDemandReviews(revPage.items);
          setOnDemandSalaries(salPage.items);
          setOnDemandInterviews(intPage.items);
        }
      })
      .finally(() => {
        if (active) setResolvingOnDemand(false);
      });

    return () => {
      active = false;
    };
  }, [slug, inMemoryResolved, isLoading]);

  if ((isLoading && companies.length === 0) || (!inMemoryResolved && resolvingOnDemand)) {
    return <CompanyDetailSkeleton />;
  }

  const resolved = inMemoryResolved || onDemandCompany || undefined;
  if (!resolved) {
    return <NotFoundPage />;
  }

  if (resolved.slug && slug !== resolved.slug) {
    return <Navigate to={`/empresa/${resolved.slug}${location.hash || ""}`} replace />;
  }

  const companyReviews = mergeCatalogById(
    reviews.filter((r) => r.companyId === resolved.id),
    onDemandReviews
  );
  const companySalaries = mergeCatalogById(
    salaries.filter((s) => s.companyId === resolved.id),
    onDemandSalaries
  );
  const companyInterviews = mergeCatalogById(
    interviews.filter((i) => i.companyId === resolved.id),
    onDemandInterviews
  );

  return (
    <CompanyDetailPage
      company={resolved}
      allCompanies={companies}
      directoryDataset={directoryDataset}
      allSalaries={salaries}
      reviews={companyReviews}
      repliesByReviewId={repliesByReviewId}
      contributorIndex={contributorIndex}
      salaries={companySalaries}
      interviews={companyInterviews}
      onBack={() => navigate("/empresas")}
      onSelectCompany={onSelectCompany}
      onOpenNewReviewForCompany={onOpenNewReviewForCompany}
      onOpenReportModal={onOpenReportModal}
      onNavigateToCompare={onNavigateToCompare}
      onRefreshData={onRefreshData}
      onReplyAdded={onReplyAdded}
      onReplyDeleted={onReplyDeleted}
      onReviewUpdated={onReviewUpdated}
    />
  );
};

const MainContent: React.FC = () => {
  const { currentUser, authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [rawCompanies, setRawCompanies] = useState<Company[]>([]);
  const [companiesCursor, setCompaniesCursor] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreCompanies, setHasMoreCompanies] = useState(false);
  const [isLoadingMoreCompanies, setIsLoadingMoreCompanies] = useState(false);

  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewReplies, setReviewReplies] = useState<ReviewReply[]>([]);
  const [salaries, setSalaries] = useState<SalaryReport[]>([]);
  const [salariesCursor, setSalariesCursor] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreSalaries, setHasMoreSalaries] = useState(false);
  const [isLoadingMoreSalaries, setIsLoadingMoreSalaries] = useState(false);

  const [interviews, setInterviews] = useState<InterviewReport[]>([]);
  const [interviewsCursor, setInterviewsCursor] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreInterviews, setHasMoreInterviews] = useState(false);
  const [isLoadingMoreInterviews, setIsLoadingMoreInterviews] = useState(false);

  const [directoryOverrides, setDirectoryOverrides] = useState<
    Partial<NationalDirectoryDataset>
  >({});
  const [isDataLoading, setIsDataLoading] = useState<boolean>(true);

  // Modal states
  const [isNewReviewModalOpen, setIsNewReviewModalOpen] = useState(false);
  const [modalInitialTab, setModalInitialTab] = useState<
    "review" | "salary" | "interview"
  >("review");
  const [preselectedCompanyId, setPreselectedCompanyId] = useState<string | undefined>(
    undefined
  );
  const [reviewToReport, setReviewToReport] = useState<Review | null>(null);
  const [isNewCompanyModalOpen, setIsNewCompanyModalOpen] = useState(false);
  const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);
  const [termsInitialTab, setTermsInitialTab] = useState<
    "privacy" | "terms" | "conduct"
  >("privacy");

  const refreshData = useCallback(async () => {
    setIsDataLoading(true);
    try {
      const isAdmin = currentUser?.role === "admin";
      const uid = currentUser?.id;

      const companiesPromise = isAdmin
        ? fetchAllCompanies({ isAdmin: true }).then((items) => ({
            items,
            lastCursor: null as QueryDocumentSnapshot<DocumentData> | null,
            hasMore: false,
          }))
        : fetchCompaniesPage({
            pageSize: 50,
            statusFilter: "approved",
          })
            .then(async (pageRes) => {
              const merged = new Map<string, Company>();
              pageRes.items.forEach((c) => merged.set(c.id, c));
              if (uid) {
                const ownItems = await fetchOwnCompanies(uid);
                ownItems.forEach((c) => merged.set(c.id, c));
              }
              return {
                items: Array.from(merged.values()),
                lastCursor: pageRes.lastCursor,
                hasMore: pageRes.hasMore,
              };
            })
            .catch(async () => {
              const items = await fetchAllCompanies({
                includeOwnPending: uid,
                isAdmin: false,
              });
              return {
                items,
                lastCursor: null as QueryDocumentSnapshot<DocumentData> | null,
                hasMore: false,
              };
            });

      const salariesPromise = isAdmin
        ? fetchAllSalaries({ ownUid: uid, isAdmin: true }).then((items) => ({
            items,
            lastCursor: null as QueryDocumentSnapshot<DocumentData> | null,
            hasMore: false,
          }))
        : fetchSalariesPage({ pageSize: 50, statusFilter: "approved" })
            .then(async (pageRes) => {
              if (!uid) return pageRes;
              const ownItems = await fetchAllSalaries({ ownUid: uid, isAdmin: false }).catch(
                () => [] as SalaryReport[]
              );
              const merged = new Map<string, SalaryReport>();
              pageRes.items.forEach((s) => merged.set(s.id, s));
              ownItems.filter((s) => s.authorUid === uid).forEach((s) => merged.set(s.id, s));
              return {
                items: Array.from(merged.values()),
                lastCursor: pageRes.lastCursor,
                hasMore: pageRes.hasMore,
              };
            })
            .catch(async () => ({
              items: await fetchAllSalaries({ ownUid: uid, isAdmin: false }),
              lastCursor: null as QueryDocumentSnapshot<DocumentData> | null,
              hasMore: false,
            }));

      const interviewsPromise = isAdmin
        ? fetchAllInterviews({ ownUid: uid, isAdmin: true }).then((items) => ({
            items,
            lastCursor: null as QueryDocumentSnapshot<DocumentData> | null,
            hasMore: false,
          }))
        : fetchInterviewsPage({ pageSize: 50, statusFilter: "approved" })
            .then(async (pageRes) => {
              if (!uid) return pageRes;
              const ownItems = await fetchAllInterviews({ ownUid: uid, isAdmin: false }).catch(
                () => [] as InterviewReport[]
              );
              const merged = new Map<string, InterviewReport>();
              pageRes.items.forEach((i) => merged.set(i.id, i));
              ownItems.filter((i) => i.authorUid === uid).forEach((i) => merged.set(i.id, i));
              return {
                items: Array.from(merged.values()),
                lastCursor: pageRes.lastCursor,
                hasMore: pageRes.hasMore,
              };
            })
            .catch(async () => ({
              items: await fetchAllInterviews({ ownUid: uid, isAdmin: false }),
              lastCursor: null as QueryDocumentSnapshot<DocumentData> | null,
              hasMore: false,
            }));

      const [compPage, revs, replies, salPage, intPage, dirRecs] = await Promise.all([
        companiesPromise,
        fetchAllReviews({ ownUid: uid, isAdmin }),
        fetchAllReviewReplies({ ownUid: uid, isAdmin }).catch(() => [] as ReviewReply[]),
        salariesPromise,
        interviewsPromise,
        fetchNationalDirectoryRecords({ isAdmin }).catch(
          () => ({}) as Partial<NationalDirectoryDataset>
        ),
      ]);

      setRawCompanies(compPage.items);
      setCompaniesCursor(compPage.lastCursor);
      setHasMoreCompanies(compPage.hasMore);
      setReviews(revs);
      setReviewReplies(replies);
      setSalaries(salPage.items);
      setSalariesCursor(salPage.lastCursor);
      setHasMoreSalaries(salPage.hasMore);
      setInterviews(intPage.items);
      setInterviewsCursor(intPage.lastCursor);
      setHasMoreInterviews(intPage.hasMore);
      setDirectoryOverrides(dirRecs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("the client is offline") || msg.includes("NOT_FOUND") || msg.includes("unavailable")) {
        console.warn("Catálogo sincronizado em modo local enquanto o Firestore não responde.");
      } else {
        console.error("Erro ao sincronizar catálogo público:", err);
      }
    } finally {
      setIsDataLoading(false);
    }
  }, [currentUser?.id, currentUser?.role]);

  const handleLoadMoreCompanies = useCallback(async () => {
    if (!hasMoreCompanies || !companiesCursor || isLoadingMoreCompanies) return;
    setIsLoadingMoreCompanies(true);
    try {
      const nextPage = await fetchCompaniesPage({
        pageSize: 25,
        cursor: companiesCursor,
        statusFilter: "approved",
      });
      setRawCompanies((prev) => {
        const merged = new Map<string, Company>();
        prev.forEach((c) => merged.set(c.id, c));
        nextPage.items.forEach((c) => merged.set(c.id, c));
        return Array.from(merged.values());
      });
      setCompaniesCursor(nextPage.lastCursor);
      setHasMoreCompanies(nextPage.hasMore);
    } catch (err) {
      console.error("Erro ao carregar página adicional de empresas:", err);
    } finally {
      setIsLoadingMoreCompanies(false);
    }
  }, [hasMoreCompanies, companiesCursor, isLoadingMoreCompanies]);

  const handleLoadMoreSalaries = useCallback(async () => {
    if (!hasMoreSalaries || !salariesCursor || isLoadingMoreSalaries) return;
    setIsLoadingMoreSalaries(true);
    try {
      const nextPage = await fetchSalariesPage({
        pageSize: 30,
        cursor: salariesCursor,
        statusFilter: "approved",
      });
      setSalaries((prev) => {
        const merged = new Map<string, SalaryReport>();
        prev.forEach((s) => merged.set(s.id, s));
        nextPage.items.forEach((s) => merged.set(s.id, s));
        return Array.from(merged.values());
      });
      setSalariesCursor(nextPage.lastCursor);
      setHasMoreSalaries(nextPage.hasMore);
    } catch (err) {
      console.error("Erro ao carregar página adicional de salários:", err);
    } finally {
      setIsLoadingMoreSalaries(false);
    }
  }, [hasMoreSalaries, salariesCursor, isLoadingMoreSalaries]);

  const handleLoadMoreInterviews = useCallback(async () => {
    if (!hasMoreInterviews || !interviewsCursor || isLoadingMoreInterviews) return;
    setIsLoadingMoreInterviews(true);
    try {
      const nextPage = await fetchInterviewsPage({
        pageSize: 30,
        cursor: interviewsCursor,
        statusFilter: "approved",
      });
      setInterviews((prev) => {
        const merged = new Map<string, InterviewReport>();
        prev.forEach((i) => merged.set(i.id, i));
        nextPage.items.forEach((i) => merged.set(i.id, i));
        return Array.from(merged.values());
      });
      setInterviewsCursor(nextPage.lastCursor);
      setHasMoreInterviews(nextPage.hasMore);
    } catch (err) {
      console.error("Erro ao carregar página adicional de entrevistas:", err);
    } finally {
      setIsLoadingMoreInterviews(false);
    }
  }, [hasMoreInterviews, interviewsCursor, isLoadingMoreInterviews]);

  useEffect(() => {
    if (!authLoading) {
      refreshData();
    }
  }, [authLoading, refreshData]);

  const mergedReviews = useMemo(
    () =>
      mergeCatalogById(
        reviews.filter((r) => !REMOVED_FICTIONAL_COMPANY_IDS.has(r.companyId)),
        INITIAL_REVIEWS
      ),
    [reviews]
  );

  const mergedSalaries = useMemo(
    () =>
      mergeCatalogById(
        salaries.filter((s) => !REMOVED_FICTIONAL_COMPANY_IDS.has(s.companyId)),
        INITIAL_SALARIES
      ),
    [salaries]
  );

  const mergedInterviews = useMemo(
    () =>
      mergeCatalogById(
        interviews.filter((i) => !REMOVED_FICTIONAL_COMPANY_IDS.has(i.companyId)),
        INITIAL_INTERVIEWS
      ),
    [interviews]
  );

  const companies = useMemo(() => {
    const cleanedRaw = rawCompanies.filter(
      (c) => !REMOVED_FICTIONAL_COMPANY_IDS.has(c.id)
    );
    const mergedRaw = mergeCatalogById(cleanedRaw, INITIAL_COMPANIES, (c) => {
      const cleanCnpj = (c.cnpj || "").replace(/\D/g, "");
      if (cleanCnpj.length === 14) return `cnpj:${cleanCnpj}`;
      return `slug:${c.slug || slugifyCompanyName(c.name)}`;
    });
    const enriched = enrichCompaniesWithLiveReviews(mergedRaw, mergedReviews).map(
      enrichCompanyWithJoinvilleDossier
    );
    if (currentUser?.role === "admin") return enriched;
    return enriched.filter(
      (c) =>
        c.status !== "rejected" &&
        (c.status === "approved" || !c.status || c.createdBy === currentUser?.id)
    );
  }, [rawCompanies, mergedReviews, currentUser?.id, currentUser?.role]);

  const directoryDataset = useMemo(
    () => buildNationalDirectoryCatalog(companies, directoryOverrides),
    [companies, directoryOverrides]
  );

  // Mantém empresas do diretório nacional pesquisáveis via /empresas e /empresa/:slug
  const allCatalogCompanies = directoryDataset.companies;

  const approvedReviews = useMemo(() => {
    if (currentUser?.role === "admin") return mergedReviews;
    return mergedReviews.filter(
      (r) => r.status === "approved" || r.userId === currentUser?.id
    );
  }, [mergedReviews, currentUser?.id, currentUser?.role]);

  const realApprovedReviews = useMemo(
    () => approvedReviews.filter((r) => !r.isSimulated && !r.excludedFromMetrics),
    [approvedReviews]
  );

  const mergedReviewReplies = useMemo(
    () =>
      mergeCatalogById(
        reviewReplies.filter((rpl) => !REMOVED_FICTIONAL_COMPANY_IDS.has(rpl.companyId)),
        INITIAL_REVIEW_REPLIES
      ),
    [reviewReplies]
  );

  const repliesByReviewId = useMemo(() => {
    const map = new Map<string, ReviewReply[]>();
    const isAdmin = currentUser?.role === "admin";
    const visible = mergedReviewReplies
      .filter(
        (rpl) =>
          rpl.status === "approved" ||
          (currentUser?.id && rpl.authorUid === currentUser.id) ||
          isAdmin
      )
      .sort((a, b) => {
        const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        if (diff !== 0) return diff;
        return a.id.localeCompare(b.id);
      });

    for (const rpl of visible) {
      const list = map.get(rpl.reviewId) || [];
      list.push(rpl);
      map.set(rpl.reviewId, list);
    }
    return map;
  }, [mergedReviewReplies, currentUser?.id, currentUser?.role]);

  const contributorIndex = useMemo(
    () =>
      buildContributorIndex({
        reviews: mergedReviews,
        replies: mergedReviewReplies,
        salaries: mergedSalaries,
        interviews: mergedInterviews,
        currentUser,
      }),
    [mergedReviews, mergedReviewReplies, mergedSalaries, mergedInterviews, currentUser]
  );

  const handleReplyAdded = useCallback((reply: ReviewReply) => {
    setReviewReplies((prev) => [...prev, reply]);
  }, []);

  const handleReplyDeleted = useCallback((replyId: string) => {
    setReviewReplies((prev) => prev.filter((r) => r.id !== replyId));
  }, []);

  const handleReviewUpdated = useCallback(
    (updated: Review) => {
      setReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      void refreshData();
    },
    [refreshData]
  );

  const stats: PlatformStats = useMemo(() => {
    const publicCompanies = allCatalogCompanies.filter(
      (c) => c.status === "approved" || !c.status
    );
    const activeEstablishments = directoryDataset.establishments.filter(
      (e) => e.operationalStatus !== "encerrado" && e.operationalStatus !== "desativado"
    );
    const publicReviews = mergedReviews.filter(
      (r) => r.status === "approved" && !r.isSimulated && !r.excludedFromMetrics
    );
    const evaluated = publicCompanies.filter((c) => (c.ratingsCount || 0) > 0);

    const municipalitiesWithCompaniesSet = new Set([
      ...publicCompanies
        .map((c) => `${normalizeLocationName(c.cityName)}-${c.state}`)
        .filter((v) => !v.startsWith("-")),
      ...activeEstablishments
        .map((e) => `${normalizeLocationName(e.city)}-${e.state}`)
        .filter((v) => !v.startsWith("-")),
    ]);
    const municipalitiesWithReviewsSet = new Set(
      evaluated
        .map((c) => `${normalizeLocationName(c.cityName)}-${c.state}`)
        .filter((v) => !v.startsWith("-"))
    );
    const statesWithRecordsSet = new Set([
      ...publicCompanies.map((c) => c.state),
      ...activeEstablishments.map((e) => e.state),
    ]);

    const totalReviewsSum = Math.max(
      publicReviews.length,
      publicCompanies.reduce((acc, c) => acc + (c.ratingsCount || 0), 0)
    );

    return {
      totalCompanies: publicCompanies.length,
      evaluatedCompanies: evaluated.length,
      totalCities: 5570,
      municipalitiesWithCompanies: municipalitiesWithCompaniesSet.size,
      municipalitiesWithApprovedReviews: municipalitiesWithReviewsSet.size,
      totalMunicipalitiesBrazil: 5570,
      totalReviews: totalReviewsSum,
      totalStates: 27,
      statesWithRecords: statesWithRecordsSet.size,
    };
  }, [allCatalogCompanies, directoryDataset.establishments, mergedReviews]);

  const companySlugMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of allCatalogCompanies) {
      map.set(c.id, c.slug || c.id);
    }
    return map;
  }, [allCatalogCompanies]);

  const handleSelectCompany = useCallback(
    (companyIdOrSlug: string) => {
      const target = resolveCompanyBySlugOrId(allCatalogCompanies, companyIdOrSlug);
      const slug = target?.slug || companyIdOrSlug;
      navigate(`/empresa/${slug}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [allCatalogCompanies, navigate]
  );

  const handleNavigateToSearch = useCallback(
    (filters?: Partial<SearchFilters>) => {
      const params = new URLSearchParams();
      if (filters?.query) params.set("q", filters.query);
      if (filters?.state) params.set("uf", filters.state);
      if (filters?.city) params.set("cidade", filters.city);
      if (filters?.segment) params.set("setor", filters.segment);
      if (filters?.contractType) params.set("regime", filters.contractType);
      if (filters?.sortBy) params.set("ordenar", filters.sortBy);

      const qs = params.toString();
      navigate(qs ? `/empresas?${qs}` : "/empresas");
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [navigate]
  );

  const urlSearchFilters = useMemo<Partial<SearchFilters>>(() => {
    return {
      query: searchParams.get("q") || "",
      state: searchParams.get("uf") || "",
      city: searchParams.get("cidade") || "",
      segment: searchParams.get("setor") || "",
      contractType: searchParams.get("regime") || "",
      sortBy: (searchParams.get("ordenar") as SearchFilters["sortBy"]) || "highest_rating",
    };
  }, [searchParams]);

  const handleOpenNewReview = (
    companyId?: string,
    initialTab: "review" | "salary" | "interview" = "review"
  ) => {
    setPreselectedCompanyId(companyId);
    setModalInitialTab(initialTab);
    setIsNewReviewModalOpen(true);
  };

  const handleOpenLegalModal = (tab: "privacy" | "terms" | "conduct") => {
    setTermsInitialTab(tab);
    setIsTermsModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans">
      <Header
        companies={allCatalogCompanies}
        directoryDataset={directoryDataset}
        onOpenNewReview={() => handleOpenNewReview()}
        onOpenNewCompany={() => setIsNewCompanyModalOpen(true)}
      />

      <main className="flex-1">
        <Suspense
          fallback={
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
              <CompanyGridSkeleton count={6} />
            </div>
          }
        >
        <Routes>
          <Route
            path="/"
            element={
              isDataLoading && rawCompanies.length === 0 ? (
                <HomePageSkeleton />
              ) : (
                <HomePage
                  companies={allCatalogCompanies}
                  directoryDataset={directoryDataset}
                  reviews={realApprovedReviews}
                  repliesByReviewId={repliesByReviewId}
                  contributorIndex={contributorIndex}
                  stats={stats}
                  companySlugMap={companySlugMap}
                  onSelectCompany={handleSelectCompany}
                  onOpenNewReview={(companyId, initialTab) =>
                    handleOpenNewReview(companyId, initialTab)
                  }
                  onNavigateToSearch={handleNavigateToSearch}
                  onOpenReportModal={(rev) => setReviewToReport(rev)}
                  onOpenNewCompanyModal={() => setIsNewCompanyModalOpen(true)}
                  onReplyAdded={handleReplyAdded}
                  onReplyDeleted={handleReplyDeleted}
                  onReviewUpdated={handleReviewUpdated}
                />
              )
            }
          />

          <Route
            path="/empresas"
            element={
              isDataLoading && rawCompanies.length === 0 ? (
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
                  <CompanyGridSkeleton count={6} />
                </div>
              ) : (
                <CompaniesPage
                  companies={allCatalogCompanies}
                  directoryDataset={directoryDataset}
                  reviews={realApprovedReviews}
                  salaries={mergedSalaries}
                  initialFilters={urlSearchFilters}
                  hasMoreCompanies={hasMoreCompanies}
                  isLoadingMoreCompanies={isLoadingMoreCompanies}
                  onLoadMoreCompanies={handleLoadMoreCompanies}
                  onSelectCompany={handleSelectCompany}
                  onOpenNewReview={() => handleOpenNewReview()}
                  onOpenNewCompanyModal={() => setIsNewCompanyModalOpen(true)}
                />
              )
            }
          />

          <Route
            path="/empresa/:slug"
            element={
              <CompanyDetailRoute
                companies={allCatalogCompanies}
                directoryDataset={directoryDataset}
                reviews={approvedReviews}
                repliesByReviewId={repliesByReviewId}
                contributorIndex={contributorIndex}
                salaries={mergedSalaries}
                interviews={mergedInterviews}
                isLoading={isDataLoading}
                onSelectCompany={handleSelectCompany}
                onOpenNewReviewForCompany={(cId, initialTab) =>
                  handleOpenNewReview(cId, initialTab)
                }
                onOpenReportModal={(rev) => setReviewToReport(rev)}
                onNavigateToCompare={(companyId) =>
                  navigate(`/comparar?a=${encodeURIComponent(companyId)}`)
                }
                onRefreshData={refreshData}
                onReplyAdded={handleReplyAdded}
                onReplyDeleted={handleReplyDeleted}
                onReviewUpdated={handleReviewUpdated}
              />
            }
          />

          <Route
            path="/grupo/:slug"
            element={
              <BusinessGroupPage
                dataset={directoryDataset}
                isLoading={isDataLoading && rawCompanies.length === 0}
              />
            }
          />

          <Route
            path="/marca/:slug"
            element={
              <BrandProfilePage
                dataset={directoryDataset}
                isLoading={isDataLoading && rawCompanies.length === 0}
              />
            }
          />

          <Route
            path="/unidade/:id"
            element={
              <EstablishmentDetailPage
                dataset={directoryDataset}
                isLoading={isDataLoading && rawCompanies.length === 0}
              />
            }
          />

          <Route
            path="/salarios"
            element={
              isDataLoading && rawCompanies.length === 0 ? (
                <div className="max-w-7xl mx-auto px-4 py-12 space-y-6">
                  <CompanyGridSkeleton count={3} />
                </div>
              ) : (
                <SalariesPage
                  companies={allCatalogCompanies}
                  salaries={mergedSalaries}
                  hasMoreSalaries={hasMoreSalaries}
                  isLoadingMoreSalaries={isLoadingMoreSalaries}
                  onLoadMoreSalaries={handleLoadMoreSalaries}
                  onSelectCompany={handleSelectCompany}
                  onOpenNewSalaryModal={(cId) => handleOpenNewReview(cId, "salary")}
                  onRefreshData={refreshData}
                />
              )
            }
          />

          <Route
            path="/entrevistas"
            element={
              isDataLoading && rawCompanies.length === 0 ? (
                <div className="max-w-7xl mx-auto px-4 py-12 space-y-6">
                  <CompanyGridSkeleton count={3} />
                </div>
              ) : (
                <InterviewsPage
                  companies={allCatalogCompanies}
                  interviews={mergedInterviews}
                  hasMoreInterviews={hasMoreInterviews}
                  isLoadingMoreInterviews={isLoadingMoreInterviews}
                  onLoadMoreInterviews={handleLoadMoreInterviews}
                  onSelectCompany={handleSelectCompany}
                  onOpenNewInterviewModal={(cId) => handleOpenNewReview(cId, "interview")}
                  onRefreshData={refreshData}
                />
              )
            }
          />

          <Route
            path="/explorar"
            element={
              isDataLoading && rawCompanies.length === 0 ? (
                <ExplorePageSkeleton />
              ) : (
                <ExplorePage
                  companies={allCatalogCompanies}
                  directoryDataset={directoryDataset}
                  onSelectCompany={handleSelectCompany}
                  onNavigateToSearch={(f) => handleNavigateToSearch(f)}
                  onOpenNewReview={(cId) => handleOpenNewReview(cId, "review")}
                  onOpenNewCompanyModal={() => setIsNewCompanyModalOpen(true)}
                />
              )
            }
          />

          <Route
            path="/comparar"
            element={
              isDataLoading && rawCompanies.length === 0 ? (
                <div className="max-w-7xl mx-auto px-4 py-12 space-y-6">
                  <CompanyGridSkeleton count={2} />
                </div>
              ) : (
                <CompareCompaniesPage
                  companies={allCatalogCompanies}
                  salaries={mergedSalaries}
                  reviews={realApprovedReviews}
                  onSelectCompany={handleSelectCompany}
                  onOpenNewReview={(cId) => handleOpenNewReview(cId, "review")}
                />
              )
            }
          />

          <Route path="/faq" element={<FaqPage />} />
          <Route path="/contato" element={<ContactPage />} />
          <Route path="/privacidade" element={<PrivacyPolicyPage />} />
          <Route path="/termos" element={<TermsOfUsePage />} />
          <Route path="/sobre" element={<AboutPage />} />

          <Route
            path="/perfil"
            element={
              <ProfilePage
                reviews={reviews}
                repliesByReviewId={repliesByReviewId}
                contributorIndex={contributorIndex}
                salaries={salaries}
                interviews={interviews}
                companySlugMap={companySlugMap}
                onOpenReportModal={(rev) => setReviewToReport(rev)}
                onRefreshData={refreshData}
                onReplyAdded={handleReplyAdded}
                onReplyDeleted={handleReplyDeleted}
              />
            }
          />

          <Route
            path="/admin"
            element={
              !authLoading && currentUser?.role === "admin" ? (
                <AdminPage
                  companies={rawCompanies}
                  reviews={reviews}
                  salaries={salaries}
                  interviews={interviews}
                  directoryDataset={directoryDataset}
                  onRefreshData={refreshData}
                />
              ) : (
                <NotFoundPage />
              )
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </Suspense>
      </main>

      <Footer onOpenLegalModal={handleOpenLegalModal} />

      {/* Modals & Banners */}
      <NewReviewModal
        isOpen={isNewReviewModalOpen}
        onClose={() => setIsNewReviewModalOpen(false)}
        companies={allCatalogCompanies}
        existingReviews={mergedReviews}
        preselectedCompanyId={preselectedCompanyId}
        initialTab={modalInitialTab}
        onReviewSubmitted={() => refreshData()}
        onSalarySubmitted={() => refreshData()}
        onInterviewSubmitted={() => refreshData()}
        onCompanyCreated={() => refreshData()}
      />

      <NewCompanyModal
        isOpen={isNewCompanyModalOpen}
        onClose={() => setIsNewCompanyModalOpen(false)}
        existingCompanies={allCatalogCompanies}
        onCompanyCreated={(createdCompany) => {
          refreshData();
          handleSelectCompany(createdCompany.slug || createdCompany.id);
        }}
      />

      <AuthModal />

      <TermsPrivacyModal
        isOpen={isTermsModalOpen}
        initialTab={termsInitialTab}
        onClose={() => setIsTermsModalOpen(false)}
      />

      <ReportModal review={reviewToReport} onClose={() => setReviewToReport(null)} />

      <LgpdBanner onOpenPrivacyModal={() => handleOpenLegalModal("privacy")} />

      <MissingIndexAdminPrompt />

      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <InspectionGuard />
            <MainContent />
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
