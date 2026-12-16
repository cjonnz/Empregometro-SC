import React, { useMemo, useState } from "react";
import * as firebaseApi from "../../lib/firebase";
import {
  applyBatchImportPlan,
  BATCH_IMPORT_CSV_TEMPLATE,
  BATCH_IMPORT_JSON_TEMPLATE,
  buildBrandChangeHistory,
  buildBrandRecord,
  buildBusinessGroupRecord,
  buildDirectoryCompanyRecord,
  buildDirectorySourceRecord,
  buildEstablishmentActivityRecord,
  buildEstablishmentPhotoRecord,
  buildEstablishmentRecord,
  buildGroupChangeHistory,
  buildManualHistoryEvent,
  computeDirectoryAdminIndicators,
  executeManualDuplicateMerge,
  filterDirectoryAdminEstablishments,
  parseAndValidateBatchImport,
  resolveDuplicateCandidate,
  VALID_UF_STATES,
  type BatchImportExecutionReport,
  type BatchImportValidationResult,
  type DirectoryQualityFilter,
} from "../../lib/directoryGovernance";
import { createDirectoryMigrationSnapshot } from "../../lib/directoryService";
import { normalizeLocationName } from "../../lib/companyMetrics";
import {
  ESTABLISHMENT_TYPE_CATALOG,
  getAllTaxonomySectors,
  getOperationalStatusLabel,
  getRelationshipTypeLabel,
  getSegmentsForSector,
  getVerificationStatusLabel,
  registerCustomTaxonomyNode,
} from "../../data/economicTaxonomy";
import type {
  Brand,
  BusinessGroup,
  Company,
  DirectorySourceType,
  DuplicateCandidate,
  Establishment,
  EstablishmentCategoryGroup,
  EstablishmentHistoryEvent,
  EstablishmentHistoryEventType,
  EstablishmentOperationalStatus,
  EstablishmentPhoto,
  InterviewReport,
  LocationAccuracy,
  NationalDirectoryDataset,
  OperationRelationshipType,
  Review,
  SalaryReport,
  TaxonomyLevel,
  UFState,
  VerificationStatus,
} from "../../types";
import {
  AlertTriangle,
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  GitMerge,
  History,
  Layers,
  MapPin,
  Plus,
  Search,
  ShieldAlert,
  Split,
  Trash2,
  Upload,
  X,
} from "lucide-react";

interface AdminDirectoryConsoleProps {
  dataset: NationalDirectoryDataset;
  legacyCompanies: Company[];
  reviews: Review[];
  salaries: SalaryReport[];
  interviews: InterviewReport[];
  adminUid: string;
  onRefreshData: () => void;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
}

type DirectorySubView =
  | "establishments"
  | "groups"
  | "brands"
  | "companies"
  | "create"
  | "duplicates"
  | "batch_import";

const QUALITY_FILTER_LABELS: Array<{ id: DirectoryQualityFilter; label: string }> = [
  { id: "all", label: "Todos os estabelecimentos" },
  { id: "complete", label: "Registros completos" },
  { id: "incomplete", label: "Registros incompletos" },
  { id: "pending_address", label: "Endereços pendentes" },
  { id: "pending_coordinates", label: "Coordenadas pendentes" },
  { id: "pending_logos", label: "Logos pendentes" },
  { id: "pending_sources", label: "Fontes pendentes" },
  { id: "duplicates", label: "Possíveis duplicidades" },
  { id: "unknown_status", label: "Situação desconhecida / pendente" },
  { id: "historical", label: "Históricos / Encerrados" },
  { id: "outdated", label: "Desatualizados (+180 dias)" },
];

export const AdminDirectoryConsole: React.FC<AdminDirectoryConsoleProps> = ({
  dataset: initialDataset,
  legacyCompanies,
  reviews,
  salaries,
  interviews,
  adminUid,
  onRefreshData,
  showToast,
}) => {
  // Permite refletir alterações imediatas na UI enquanto onRefreshData sincroniza com Firestore
  const [localDataset, setLocalDataset] = useState<NationalDirectoryDataset | null>(null);
  const dataset = localDataset || initialDataset;

  const [subView, setSubView] = useState<DirectorySubView>("establishments");
  const [qualityFilter, setQualityFilter] = useState<DirectoryQualityFilter>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [entitySearchTerm, setEntitySearchTerm] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal de edição completa de estabelecimento + histórico + atividade + fonte + fotos
  const [editingEst, setEditingEst] = useState<Establishment | null>(null);
  const [editUnitName, setEditUnitName] = useState("");
  const [editStatus, setEditStatus] = useState<EstablishmentOperationalStatus>("ativo");
  const [editVerification, setEditVerification] =
    useState<VerificationStatus>("confirmado_registro_publico");
  const [editAddress, setEditAddress] = useState("");
  const [editLat, setEditLat] = useState("");
  const [editLng, setEditLng] = useState("");
  const [editAccuracy, setEditAccuracy] = useState<LocationAccuracy>("aproximada");
  const [editOpenedAt, setEditOpenedAt] = useState("");
  const [editClosedAt, setEditClosedAt] = useState("");
  const [editSecondaryTypesText, setEditSecondaryTypesText] = useState("");
  const [editPhotos, setEditPhotos] = useState<EstablishmentPhoto[]>([]);
  const [photoCat, setPhotoCat] = useState<EstablishmentPhoto["category"]>("fachada");
  const [photoUrl, setPhotoUrl] = useState("");
  const [photoDesc, setPhotoDesc] = useState("");
  const [photoSource, setPhotoSource] = useState("");
  const [editSourceName, setEditSourceName] = useState("");
  const [editSourceType, setEditSourceType] = useState<DirectorySourceType>("site_oficial");
  const [editSourceUrl, setEditSourceUrl] = useState("");
  const [editSecondaryActivityName, setEditSecondaryActivityName] = useState("");
  const [editSecondaryActivityRoleDesc, setEditSecondaryActivityRoleDesc] = useState("");
  const [manualHistType, setManualHistType] = useState<EstablishmentHistoryEventType>("correcao_cadastral");
  const [manualHistDate, setManualHistDate] = useState("");
  const [manualHistNotes, setManualHistNotes] = useState("");
  const [manualHistSourceLabel, setManualHistSourceLabel] = useState("");

  // Modal de edição de Grupo Econômico
  const [editingGroup, setEditingGroup] = useState<BusinessGroup | null>(null);
  const [editGrpTradeName, setEditGrpTradeName] = useState("");
  const [editGrpOfficialName, setEditGrpOfficialName] = useState("");
  const [editGrpDescription, setEditGrpDescription] = useState("");
  const [editGrpHistorySummary, setEditGrpHistorySummary] = useState("");
  const [editGrpOriginCountry, setEditGrpOriginCountry] = useState("Brasil");
  const [editGrpWebsite, setEditGrpWebsite] = useState("");
  const [editGrpLogoUrl, setEditGrpLogoUrl] = useState("");
  const [editGrpStatus, setEditGrpStatus] = useState<BusinessGroup["operationalStatus"]>("ativo");
  const [editGrpVerification, setEditGrpVerification] =
    useState<VerificationStatus>("confirmado_fonte_oficial");

  // Modal de edição de Marca
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [editBrName, setEditBrName] = useState("");
  const [editBrSegment, setEditBrSegment] = useState("");
  const [editBrDescription, setEditBrDescription] = useState("");
  const [editBrGroupId, setEditBrGroupId] = useState("");
  const [editBrOwnerCompanyId, setEditBrOwnerCompanyId] = useState("");
  const [editBrWebsite, setEditBrWebsite] = useState("");
  const [editBrLogoUrl, setEditBrLogoUrl] = useState("");
  const [editBrProductsText, setEditBrProductsText] = useState("");
  const [editBrStatus, setEditBrStatus] = useState<Brand["status"]>("ativa");
  const [editBrVerification, setEditBrVerification] =
    useState<VerificationStatus>("confirmado_fonte_oficial");

  // Modal de edição de Empresa Operadora (PJ)
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [editCompName, setEditCompName] = useState("");
  const [editCompCommercialName, setEditCompCommercialName] = useState("");
  const [editCompCnpj, setEditCompCnpj] = useState("");
  const [editCompGroupId, setEditCompGroupId] = useState("");
  const [editCompState, setEditCompState] = useState<UFState>("SC");
  const [editCompCity, setEditCompCity] = useState("");
  const [editCompSector, setEditCompSector] = useState("Serviços");
  const [editCompWebsite, setEditCompWebsite] = useState("");
  const [editCompVerification, setEditCompVerification] =
    useState<VerificationStatus>("confirmado_registro_publico");
  const [editCompDescription, setEditCompDescription] = useState("");

  // Modal de Unificação Manual de Duplicidade (§23)
  const [mergingCandidate, setMergingCandidate] = useState<DuplicateCandidate | null>(null);
  const [mergeKeepId, setMergeKeepId] = useState("");
  const [mergeJustification, setMergeJustification] = useState("");
  const [mergeSourceLabel, setMergeSourceLabel] = useState("Auditoria documental administrativa");

  // Formulários de criação (§24)
  const [createKind, setCreateKind] = useState<
    "establishment" | "company" | "group" | "brand" | "taxonomy"
  >("establishment");

  // Novo Grupo
  const [grpTradeName, setGrpTradeName] = useState("");
  const [grpOfficialName, setGrpOfficialName] = useState("");
  const [grpOriginCountry, setGrpOriginCountry] = useState("Brasil");
  const [grpDescription, setGrpDescription] = useState("");
  const [grpSector, setGrpSector] = useState("Indústria");
  const [grpWebsite, setGrpWebsite] = useState("");

  // Nova Empresa (PJ)
  const [newCompName, setNewCompName] = useState("");
  const [newCompCommercialName, setNewCompCommercialName] = useState("");
  const [newCompCnpj, setNewCompCnpj] = useState("");
  const [newCompGroupId, setNewCompGroupId] = useState("");
  const [newCompState, setNewCompState] = useState<UFState>("SC");
  const [newCompCity, setNewCompCity] = useState("");
  const [newCompSector, setNewCompSector] = useState("Indústria");
  const [newCompWebsite, setNewCompWebsite] = useState("");
  const [newCompDescription, setNewCompDescription] = useState("");

  // Nova Marca
  const [brandName, setBrandName] = useState("");
  const [brandGroupId, setBrandGroupId] = useState("");
  const [brandOwnerCompanyId, setBrandOwnerCompanyId] = useState("");
  const [brandSegment, setBrandSegment] = useState("Varejo de Cosméticos e Perfumaria");
  const [brandDescription, setBrandDescription] = useState("");

  // Novo Estabelecimento
  const [newEstName, setNewEstName] = useState("");
  const [newEstCompanyId, setNewEstCompanyId] = useState(dataset.companies[0]?.id || "");
  const [newEstGroupId, setNewEstGroupId] = useState("");
  const [newEstBrandId, setNewEstBrandId] = useState("");
  const [newEstRelationship, setNewEstRelationship] =
    useState<OperationRelationshipType>("propria");
  const [newEstCategoryGroup, setNewEstCategoryGroup] =
    useState<EstablishmentCategoryGroup>("industrial");
  const [newEstType, setNewEstType] = useState("Fábrica");
  const [newEstSector, setNewEstSector] = useState("Indústria");
  const [newEstSegment, setNewEstSegment] = useState("Eletroeletrônicos e Eletrodomésticos");
  const [newEstState, setNewEstState] = useState<UFState>("SC");
  const [newEstCity, setNewEstCity] = useState("");
  const [newEstAddress, setNewEstAddress] = useState("");
  const [newEstLat, setNewEstLat] = useState("");
  const [newEstLng, setNewEstLng] = useState("");
  const [newEstStatus, setNewEstStatus] = useState<EstablishmentOperationalStatus>("ativo");
  const [newEstVerification, setNewEstVerification] =
    useState<VerificationStatus>("pendente_verificacao");

  // Nova Taxonomia Personalizada
  const [taxLevel, setTaxLevel] = useState<TaxonomyLevel>("specialty");
  const [taxName, setTaxName] = useState("");
  const [taxParent, setTaxParent] = useState("");
  const [taxCnaes, setTaxCnaes] = useState("");

  // Resolução de Duplicidade (§23)
  const [dupNotesById, setDupNotesById] = useState<Record<string, string>>({});

  // Importação em Lote (§25)
  const [importFormat, setImportFormat] = useState<"json" | "csv">("json");
  const [importRawText, setImportRawText] = useState("");
  const [importPlan, setImportPlan] = useState<BatchImportValidationResult | null>(null);
  const [importReport, setImportReport] = useState<BatchImportExecutionReport | null>(null);

  const indicators = useMemo(() => computeDirectoryAdminIndicators(dataset), [dataset]);

  const filteredEstablishments = useMemo(
    () => filterDirectoryAdminEstablishments(dataset, qualityFilter, searchTerm),
    [dataset, qualityFilter, searchTerm]
  );

  const companiesById = useMemo(
    () => new Map(dataset.companies.map((c) => [c.id, c])),
    [dataset.companies]
  );
  const groupsById = useMemo(
    () => new Map(dataset.groups.map((g) => [g.id, g])),
    [dataset.groups]
  );

  const availableTypesForCategory = useMemo(
    () =>
      ESTABLISHMENT_TYPE_CATALOG.find((c) => c.categoryGroup === newEstCategoryGroup)?.types || [
        "Unidade operacional",
      ],
    [newEstCategoryGroup]
  );

  const availableSegmentsForSector = useMemo(
    () => getSegmentsForSector(newEstSector),
    [newEstSector]
  );

  const filteredGroups = useMemo(() => {
    const q = normalizeLocationName(entitySearchTerm);
    return dataset.groups.filter((g) => {
      if (!q) return true;
      return normalizeLocationName(
        `${g.tradeName} ${g.officialName} ${g.originCountry} ${g.economicSectors.join(" ")}`
      ).includes(q);
    });
  }, [dataset.groups, entitySearchTerm]);

  const filteredBrands = useMemo(() => {
    const q = normalizeLocationName(entitySearchTerm);
    return dataset.brands.filter((b) => {
      if (!q) return true;
      const grp = b.businessGroupId ? groupsById.get(b.businessGroupId)?.tradeName || "" : "";
      return normalizeLocationName(`${b.name} ${b.segment} ${grp}`).includes(q);
    });
  }, [dataset.brands, entitySearchTerm, groupsById]);

  const filteredCompanies = useMemo(() => {
    const q = normalizeLocationName(entitySearchTerm);
    return dataset.companies.filter((c) => {
      if (!q) return true;
      const grp = c.businessGroupId ? groupsById.get(c.businessGroupId)?.tradeName || "" : "";
      return normalizeLocationName(
        `${c.name} ${c.commercialName || ""} ${c.cnpj || ""} ${c.cityName} ${c.state} ${grp}`
      ).includes(q);
    });
  }, [dataset.companies, entitySearchTerm, groupsById]);

  const openEditEstablishment = (est: Establishment) => {
    setEditingEst(est);
    setEditUnitName(est.unitName);
    setEditStatus(est.operationalStatus);
    setEditVerification(est.verificationStatus);
    setEditAddress(est.address || "");
    setEditLat(est.coordinates ? String(est.coordinates.lat) : "");
    setEditLng(est.coordinates ? String(est.coordinates.lng) : "");
    setEditAccuracy(est.locationAccuracy);
    setEditOpenedAt(est.openedAt || "");
    setEditClosedAt(est.closedAt || "");
    setEditSecondaryTypesText((est.secondaryTypes || []).join(", "));
    setEditPhotos(est.photos ? [...est.photos] : []);
    setPhotoCat("fachada");
    setPhotoUrl("");
    setPhotoDesc("");
    setPhotoSource("");
    setEditSourceName("");
    setEditSourceType("site_oficial");
    setEditSourceUrl("");
    setEditSecondaryActivityName("");
    setEditSecondaryActivityRoleDesc("");
    setManualHistType("correcao_cadastral");
    setManualHistDate("");
    setManualHistNotes("");
    setManualHistSourceLabel("");
  };

  const handleAddEstablishmentPhoto = () => {
    if (!editingEst) return;
    const res = buildEstablishmentPhotoRecord({
      establishmentId: editingEst.id,
      category: photoCat,
      url: photoUrl,
      description: photoDesc,
      sourceName: photoSource,
    });
    if (res.error || !res.photo) {
      showToast(res.error || "Dados da fotografia inválidos.", "error");
      return;
    }
    setEditPhotos((prev) => [...prev, res.photo!].slice(0, 20));
    setPhotoUrl("");
    setPhotoDesc("");
    setPhotoSource("");
    showToast("Fotografia adicionada à lista (salve o formulário para gravar).", "info");
  };

  const handleSaveEditEstablishment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEst) return;
    setSaving(true);
    try {
      const nextSources = [...dataset.sources];
      const nextSourceIds = [...editingEst.sourceIds];
      const addedSources = [];

      if (editSourceName.trim().length >= 2) {
        const src = buildDirectorySourceRecord({
          sourceType: editSourceType,
          name: editSourceName,
          url: editSourceUrl || null,
        });
        nextSources.push(src);
        nextSourceIds.push(src.id);
        addedSources.push(src);
      }

      let manualEvent: EstablishmentHistoryEvent | null = null;
      if (manualHistNotes.trim()) {
        const evRes = buildManualHistoryEvent({
          entityType: "establishment",
          entityId: editingEst.id,
          eventType: manualHistType,
          eventDate: manualHistDate || null,
          sourceLabel: manualHistSourceLabel || editSourceName || "Registro administrativo auditado",
          notes: manualHistNotes,
        });
        if (evRes.error || !evRes.event) {
          showToast(evRes.error || "Evento histórico inválido.", "error");
          setSaving(false);
          return;
        }
        manualEvent = evRes.event;
      }

      const latNum = editLat.trim() !== "" ? Number(editLat) : null;
      const lngNum = editLng.trim() !== "" ? Number(editLng) : null;
      const secondaryTypes = editSecondaryTypesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const built = buildEstablishmentRecord(
        {
          id: editingEst.id,
          unitName: editUnitName,
          businessGroupId: editingEst.businessGroupId ?? null,
          companyId: editingEst.companyId,
          brandIds: editingEst.brandIds,
          primaryBrandId: editingEst.primaryBrandId ?? null,
          relationshipType: editingEst.relationshipType,
          categoryGroup: editingEst.categoryGroup,
          establishmentType: editingEst.establishmentType,
          secondaryTypes,
          sector: editingEst.economicTaxonomy.sector,
          segment: editingEst.economicTaxonomy.segment,
          specialty: editingEst.economicTaxonomy.specialty,
          productsOrServices: editingEst.economicTaxonomy.productsOrServices,
          state: editingEst.state,
          city: editingEst.city,
          neighborhood: editingEst.neighborhood,
          address: editAddress.trim() || null,
          postalCode: editingEst.postalCode || null,
          lat: latNum,
          lng: lngNum,
          locationAccuracy: editAccuracy,
          officialUrl: editingEst.officialUrl || null,
          operationalStatus: editStatus,
          openedAt: editOpenedAt.trim() || null,
          closedAt: editClosedAt.trim() || null,
          verificationStatus: editVerification,
          sourceIds: nextSourceIds,
          photos: editPhotos,
        },
        editingEst
      );

      if (built.error) {
        showToast(built.error, "error");
        setSaving(false);
        return;
      }

      const addedActivities = [];
      let updatedEst = built.establishment;
      if (editSecondaryActivityName.trim().length >= 2) {
        const act = buildEstablishmentActivityRecord({
          establishmentId: updatedEst.id,
          role: "secundaria",
          activityName: editSecondaryActivityName,
          operationalFunction: editSecondaryActivityRoleDesc.trim() || editSecondaryActivityName,
          sector: updatedEst.economicTaxonomy.sector,
          segment: updatedEst.economicTaxonomy.segment,
          specialty: updatedEst.economicTaxonomy.specialty,
          sourceIds: nextSourceIds,
          verificationStatus: editVerification,
        });
        addedActivities.push(act);
        updatedEst = {
          ...updatedEst,
          secondaryActivityIds: [...(updatedEst.secondaryActivityIds || []), act.id],
        };
      }

      const allNewHistory = [
        ...built.historyEvents,
        ...(manualEvent ? [manualEvent] : []),
      ];

      if (typeof firebaseApi.saveBatchDirectoryChangesInFirestore === "function") {
        await firebaseApi.saveBatchDirectoryChangesInFirestore(
          {
            establishments: [updatedEst],
            sources: addedSources,
            activities: addedActivities,
            history: allNewHistory,
          },
          adminUid
        );
      }

      setLocalDataset({
        ...dataset,
        establishments: dataset.establishments.map((item) =>
          item.id === updatedEst.id ? updatedEst : item
        ),
        sources: nextSources,
        activities: [...dataset.activities, ...addedActivities],
        history: [...dataset.history, ...allNewHistory],
      });

      showToast(
        allNewHistory.length > 0
          ? `Unidade atualizada com ${allNewHistory.length} evento(s) no histórico.`
          : "Unidade atualizada com sucesso.",
        "success"
      );
      setEditingEst(null);
      onRefreshData();
    } catch {
      showToast("Erro ao salvar estabelecimento.", "error");
    } finally {
      setSaving(false);
    }
  };

  const openEditGroup = (grp: BusinessGroup) => {
    setEditingGroup(grp);
    setEditGrpTradeName(grp.tradeName);
    setEditGrpOfficialName(grp.officialName);
    setEditGrpDescription(grp.institutionalDescription);
    setEditGrpHistorySummary(grp.historySummary || "");
    setEditGrpOriginCountry(grp.originCountry);
    setEditGrpWebsite(grp.officialWebsite || "");
    setEditGrpLogoUrl(grp.officialLogoUrl || "");
    setEditGrpStatus(grp.operationalStatus);
    setEditGrpVerification(grp.verificationStatus);
  };

  const handleSaveEditGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGroup) return;
    if (editGrpTradeName.trim().length < 2 || editGrpDescription.trim().length < 5) {
      showToast("Nome comercial e descrição institucional são obrigatórios.", "error");
      return;
    }
    setSaving(true);
    try {
      const updated = buildBusinessGroupRecord(
        {
          id: editingGroup.id,
          officialName: editGrpOfficialName || editGrpTradeName,
          tradeName: editGrpTradeName,
          institutionalDescription: editGrpDescription,
          historySummary: editGrpHistorySummary,
          originCountry: editGrpOriginCountry,
          officialWebsite: editGrpWebsite.trim() || null,
          officialLogoUrl: editGrpLogoUrl.trim() || null,
          economicSectors: editingGroup.economicSectors,
          segments: editingGroup.segments,
          operationalStatus: editGrpStatus,
          verificationStatus: editGrpVerification,
        },
        editingGroup
      );
      const histEvents = buildGroupChangeHistory(editingGroup, updated);
      if (typeof firebaseApi.saveBatchDirectoryChangesInFirestore === "function") {
        await firebaseApi.saveBatchDirectoryChangesInFirestore(
          { groups: [updated], history: histEvents },
          adminUid
        );
      }
      setLocalDataset({
        ...dataset,
        groups: dataset.groups.map((g) => (g.id === updated.id ? updated : g)),
        history: [...dataset.history, ...histEvents],
      });
      setEditingGroup(null);
      showToast(`Grupo "${updated.tradeName}" atualizado.`, "success");
      onRefreshData();
    } catch {
      showToast("Erro ao salvar alterações do grupo.", "error");
    } finally {
      setSaving(false);
    }
  };

  const openEditBrand = (br: Brand) => {
    setEditingBrand(br);
    setEditBrName(br.name);
    setEditBrSegment(br.segment);
    setEditBrDescription(br.description);
    setEditBrGroupId(br.businessGroupId || "");
    setEditBrOwnerCompanyId(br.ownerCompanyId || "");
    setEditBrWebsite(br.officialWebsite || "");
    setEditBrLogoUrl(br.logoUrl || "");
    setEditBrProductsText((br.productsOrServices || []).join(", "));
    setEditBrStatus(br.status);
    setEditBrVerification(br.verificationStatus);
  };

  const handleSaveEditBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBrand) return;
    if (editBrName.trim().length < 2 || editBrDescription.trim().length < 5) {
      showToast("Nome e descrição da marca são obrigatórios.", "error");
      return;
    }
    setSaving(true);
    try {
      const updated = buildBrandRecord(
        {
          id: editingBrand.id,
          name: editBrName,
          segment: editBrSegment,
          description: editBrDescription,
          businessGroupId: editBrGroupId || null,
          ownerCompanyId: editBrOwnerCompanyId || null,
          officialWebsite: editBrWebsite.trim() || null,
          logoUrl: editBrLogoUrl.trim() || null,
          productsOrServices: editBrProductsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          status: editBrStatus,
          verificationStatus: editBrVerification,
        },
        editingBrand
      );
      const histEvents = buildBrandChangeHistory(editingBrand, updated);
      if (typeof firebaseApi.saveBatchDirectoryChangesInFirestore === "function") {
        await firebaseApi.saveBatchDirectoryChangesInFirestore(
          { brands: [updated], history: histEvents },
          adminUid
        );
      }
      setLocalDataset({
        ...dataset,
        brands: dataset.brands.map((b) => (b.id === updated.id ? updated : b)),
        history: [...dataset.history, ...histEvents],
      });
      setEditingBrand(null);
      showToast(`Marca "${updated.name}" atualizada.`, "success");
      onRefreshData();
    } catch {
      showToast("Erro ao salvar alterações da marca.", "error");
    } finally {
      setSaving(false);
    }
  };

  const openEditCompany = (comp: Company) => {
    setEditingCompany(comp);
    setEditCompName(comp.name);
    setEditCompCommercialName(comp.commercialName || comp.name);
    setEditCompCnpj(comp.cnpj || "");
    setEditCompGroupId(comp.businessGroupId || "");
    setEditCompState(comp.state);
    setEditCompCity(comp.cityName);
    setEditCompSector(comp.economicSector || "Serviços");
    setEditCompWebsite(comp.websiteUrl || "");
    setEditCompVerification(comp.verificationStatus || "pendente_verificacao");
    setEditCompDescription(comp.description || "");
  };

  const handleSaveEditCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCompany) return;
    const built = buildDirectoryCompanyRecord(
      {
        id: editingCompany.id,
        name: editCompName,
        commercialName: editCompCommercialName,
        cnpj: editCompCnpj,
        businessGroupId: editCompGroupId || null,
        state: editCompState,
        cityName: editCompCity,
        economicSector: editCompSector,
        websiteUrl: editCompWebsite,
        verificationStatus: editCompVerification,
        description: editCompDescription,
      },
      editingCompany
    );
    if (built.error || !built.company) {
      showToast(built.error || "Dados da empresa inválidos.", "error");
      return;
    }
    setSaving(true);
    try {
      if (typeof firebaseApi.saveBatchDirectoryChangesInFirestore === "function") {
        await firebaseApi.saveBatchDirectoryChangesInFirestore(
          { companies: [built.company], history: built.historyEvents },
          adminUid
        );
      }
      setLocalDataset({
        ...dataset,
        companies: dataset.companies.map((c) => (c.id === built.company!.id ? built.company! : c)),
        history: [...dataset.history, ...built.historyEvents],
      });
      setEditingCompany(null);
      showToast(`Empresa "${built.company.name}" atualizada.`, "success");
      onRefreshData();
    } catch {
      showToast("Erro ao salvar alterações da empresa.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBusinessGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (grpTradeName.trim().length < 2 || grpDescription.trim().length < 5) {
      showToast("Informe o nome comercial e a descrição institucional do grupo.", "error");
      return;
    }
    setSaving(true);
    try {
      const grp: BusinessGroup = buildBusinessGroupRecord({
        officialName: grpOfficialName || grpTradeName,
        tradeName: grpTradeName,
        institutionalDescription: grpDescription,
        originCountry: grpOriginCountry,
        officialWebsite: grpWebsite || null,
        economicSectors: [grpSector],
        segments: getSegmentsForSector(grpSector).slice(0, 2),
      });
      if (typeof firebaseApi.saveBusinessGroupInFirestore === "function") {
        await firebaseApi.saveBusinessGroupInFirestore(grp);
      }
      setLocalDataset({ ...dataset, groups: [...dataset.groups, grp] });
      setGrpTradeName("");
      setGrpOfficialName("");
      setGrpDescription("");
      setGrpWebsite("");
      showToast(`Grupo "${grp.tradeName}" cadastrado.`, "success");
      onRefreshData();
    } catch {
      showToast("Erro ao salvar grupo empresarial.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (brandName.trim().length < 2 || brandDescription.trim().length < 5) {
      showToast("Informe nome e descrição da marca.", "error");
      return;
    }
    setSaving(true);
    try {
      const br: Brand = buildBrandRecord({
        name: brandName,
        description: brandDescription,
        businessGroupId: brandGroupId || null,
        ownerCompanyId: brandOwnerCompanyId || null,
        segment: brandSegment,
      });
      if (typeof firebaseApi.saveBrandInFirestore === "function") {
        await firebaseApi.saveBrandInFirestore(br);
      }
      setLocalDataset({ ...dataset, brands: [...dataset.brands, br] });
      setBrandName("");
      setBrandDescription("");
      showToast(`Marca "${br.name}" cadastrada.`, "success");
      onRefreshData();
    } catch {
      showToast("Erro ao salvar marca.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateEstablishment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEstCompanyId) {
      showToast("Selecione a empresa operadora (PJ).", "error");
      return;
    }
    setSaving(true);
    try {
      const built = buildEstablishmentRecord({
        unitName: newEstName,
        businessGroupId: newEstGroupId || null,
        companyId: newEstCompanyId,
        primaryBrandId: newEstBrandId || null,
        brandIds: newEstBrandId ? [newEstBrandId] : [],
        relationshipType: newEstRelationship,
        categoryGroup: newEstCategoryGroup,
        establishmentType: newEstType,
        sector: newEstSector,
        segment: newEstSegment,
        state: newEstState,
        city: newEstCity,
        address: newEstAddress.trim() || null,
        lat: newEstLat.trim() !== "" ? Number(newEstLat) : null,
        lng: newEstLng.trim() !== "" ? Number(newEstLng) : null,
        operationalStatus: newEstStatus,
        verificationStatus: newEstVerification,
      });
      if (built.error) {
        showToast(built.error, "error");
        setSaving(false);
        return;
      }
      if (typeof firebaseApi.saveEstablishmentInFirestore === "function") {
        await firebaseApi.saveEstablishmentInFirestore(built.establishment);
      }
      setLocalDataset({
        ...dataset,
        establishments: [...dataset.establishments, built.establishment],
      });
      setNewEstName("");
      setNewEstCity("");
      setNewEstAddress("");
      setNewEstLat("");
      setNewEstLng("");
      showToast(`Unidade "${built.establishment.unitName}" adicionada ao diretório.`, "success");
      onRefreshData();
    } catch {
      showToast("Erro ao cadastrar estabelecimento.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTaxonomyNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (taxName.trim().length < 2) {
      showToast("Informe o nome do novo item econômico.", "error");
      return;
    }
    setSaving(true);
    try {
      const node = registerCustomTaxonomyNode({
        level: taxLevel,
        name: taxName,
        parentId: taxParent.trim() || null,
        cnaeCodes: taxCnaes
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
      });
      if (typeof firebaseApi.saveCustomTaxonomyNodeInFirestore === "function") {
        await firebaseApi.saveCustomTaxonomyNodeInFirestore(node);
      }
      setTaxName("");
      setTaxParent("");
      setTaxCnaes("");
      showToast(`Nó taxonômico "${node.name}" registrado.`, "success");
    } catch {
      showToast("Erro ao salvar item de taxonomia.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    const built = buildDirectoryCompanyRecord({
      name: newCompName,
      commercialName: newCompCommercialName || newCompName,
      cnpj: newCompCnpj,
      businessGroupId: newCompGroupId || null,
      state: newCompState,
      cityName: newCompCity,
      economicSector: newCompSector,
      websiteUrl: newCompWebsite,
      description: newCompDescription,
    });
    if (built.error || !built.company) {
      showToast(built.error || "Dados da empresa inválidos.", "error");
      return;
    }
    setSaving(true);
    try {
      if (typeof firebaseApi.saveBatchDirectoryChangesInFirestore === "function") {
        await firebaseApi.saveBatchDirectoryChangesInFirestore(
          { companies: [built.company] },
          adminUid
        );
      }
      setLocalDataset({ ...dataset, companies: [...dataset.companies, built.company] });
      setNewCompName("");
      setNewCompCommercialName("");
      setNewCompCnpj("");
      setNewCompCity("");
      setNewCompWebsite("");
      setNewCompDescription("");
      showToast(`Empresa "${built.company.name}" cadastrada no diretório.`, "success");
      onRefreshData();
    } catch {
      showToast("Erro ao cadastrar empresa (PJ).", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleResolveDuplicate = async (
    dup: DuplicateCandidate,
    decision: "separados_confirmado" | "fundido_manual"
  ) => {
    if (decision === "fundido_manual") {
      setMergingCandidate(dup);
      setMergeKeepId(dup.primaryId);
      setMergeJustification(dupNotesById[dup.id] || "");
      setMergeSourceLabel("Auditoria documental administrativa");
      return;
    }
    setSaving(true);
    try {
      const customNote = dupNotesById[dup.id] || "";
      const { updatedCandidate, historyEvent } = resolveDuplicateCandidate(dup, decision, {
        notes: customNote,
      });
      if (typeof firebaseApi.saveBatchDirectoryChangesInFirestore === "function") {
        await firebaseApi.saveBatchDirectoryChangesInFirestore(
          {
            duplicates: [updatedCandidate],
            history: [historyEvent],
          },
          adminUid
        );
      }
      setLocalDataset({
        ...dataset,
        duplicates: dataset.duplicates.map((item) =>
          item.id === dup.id ? updatedCandidate : item
        ),
        history: [...dataset.history, historyEvent],
      });
      showToast("Registros mantidos separados por validação manual.", "info");
      onRefreshData();
    } catch {
      showToast("Erro ao registrar decisão de duplicidade.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleExecuteManualMerge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mergingCandidate) return;
    const mergeId =
      mergeKeepId === mergingCandidate.primaryId
        ? mergingCandidate.candidateId
        : mergingCandidate.primaryId;

    const result = executeManualDuplicateMerge(mergingCandidate, {
      keepId: mergeKeepId,
      mergeId,
      notes: mergeJustification,
      sourceLabel: mergeSourceLabel,
      dataset,
    });
    if (result.error || !result.delta || !result.nextDataset) {
      showToast(result.error || "Não foi possível concluir a unificação.", "error");
      return;
    }

    setSaving(true);
    try {
      if (typeof firebaseApi.saveBatchDirectoryChangesInFirestore === "function") {
        await firebaseApi.saveBatchDirectoryChangesInFirestore(result.delta, adminUid);
      }
      setLocalDataset(result.nextDataset);
      setMergingCandidate(null);
      showToast(result.summary || "Unificação manual executada com histórico auditável.", "success");
      onRefreshData();
    } catch {
      showToast("Erro ao gravar unificação manual no Firestore.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleValidateBatchImport = () => {
    setImportReport(null);
    const result = parseAndValidateBatchImport(importRawText, importFormat, dataset);
    setImportPlan(result);
    if (result.canCommit) {
      showToast(
        `Prévia validada: ${result.summary.newRecords} novo(s) e ${result.summary.updatedRecords} atualização(ões).`,
        "success"
      );
    } else {
      showToast(
        `Validação encontrou ${result.summary.errorsCount} erro(s) impeditivo(s).`,
        "error"
      );
    }
  };

  const handleCommitBatchImport = async () => {
    if (!importPlan || !importPlan.canCommit) return;
    setSaving(true);
    try {
      const { nextDataset, report } = applyBatchImportPlan(dataset, importPlan);
      if (typeof firebaseApi.saveBatchDirectoryChangesInFirestore === "function") {
        await firebaseApi.saveBatchDirectoryChangesInFirestore(
          importPlan.stagedDelta,
          adminUid
        );
      }
      setLocalDataset(nextDataset);
      setImportReport(report);
      showToast(
        `Importação concluída: ${report.createdCount} criado(s), ${report.updatedCount} atualizado(s).`,
        "success"
      );
      onRefreshData();
    } catch {
      showToast("Erro ao gravar importação em lote.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSeedDirectory = async () => {
    setSaving(true);
    try {
      if (typeof firebaseApi.seedNationalDirectoryInFirestore === "function") {
        const count = await firebaseApi.seedNationalDirectoryInFirestore(dataset, adminUid);
        showToast(
          `Diretório nacional sincronizado no Firestore (${count} documentos preservando catálogo legado).`,
          "success"
        );
        onRefreshData();
      }
    } catch {
      showToast("Erro ao sincronizar diretório nacional.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadSnapshot = () => {
    const snap = createDirectoryMigrationSnapshot({
      companies: legacyCompanies,
      reviews,
      salaries,
      interviews,
      directory: dataset,
    });
    const payload = { ...snap, directoryData: dataset };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `empregometro-diretorio-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Snapshot completo de auditoria e migração exportado.", "success");
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith(".csv")) {
      setImportFormat("csv");
    } else if (file.name.toLowerCase().endsWith(".json")) {
      setImportFormat("json");
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImportRawText(String(reader.result || ""));
      setImportPlan(null);
      setImportReport(null);
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="p-5 rounded-2xl border border-slate-200 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-black text-slate-900">
            Governança do Diretório Empresarial Nacional
          </h2>
          <p className="text-sm text-slate-600">
            Gestão relacional (Grupos, Empresas, Marcas, Unidades e Atividades), controle de qualidade, duplicidades sem fusão automática e importação em lote.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSnapshot}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Snapshot Migração JSON</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSeedDirectory}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Database className="w-3.5 h-3.5" />
            <span>Sincronizar Diretório Seed</span>
          </button>
        </div>
      </div>

      {/* §24 Internal Quality Indicators */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          {
            filter: "all" as DirectoryQualityFilter,
            label: "Unidades Totais",
            value: indicators.totalEstablishments,
            sub: `${indicators.totalGroups} grupos • ${indicators.totalBrands} marcas`,
            tone: "text-slate-900",
          },
          {
            filter: "complete" as DirectoryQualityFilter,
            label: "Registros Completos",
            value: indicators.completeEstablishmentsCount,
            sub: `${indicators.incompleteEstablishmentsCount} incompletos`,
            tone: "text-emerald-700",
          },
          {
            filter: "pending_address" as DirectoryQualityFilter,
            label: "Endereços Pendentes",
            value: indicators.pendingAddressCount,
            sub: `${indicators.pendingCoordinatesCount} sem coordenada`,
            tone: "text-amber-700",
          },
          {
            filter: "pending_sources" as DirectoryQualityFilter,
            label: "Fontes Pendentes",
            value: indicators.pendingSourcesCount,
            sub: `${indicators.pendingLogosCount} logos pendentes`,
            tone: "text-amber-700",
          },
          {
            filter: "duplicates" as DirectoryQualityFilter,
            label: "Duplicidades / Históricas",
            value: indicators.pendingDuplicatesCount,
            sub: `${indicators.historicalCount} encerradas • ${indicators.outdatedCount} antigas`,
            tone: indicators.pendingDuplicatesCount > 0 ? "text-rose-700" : "text-slate-800",
          },
        ].map((card) => {
          const active = qualityFilter === card.filter && subView === "establishments";
          return (
            <button
              type="button"
              key={card.filter}
              onClick={() => {
                setSubView("establishments");
                setQualityFilter(card.filter);
              }}
              className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                active
                  ? "border-blue-600 bg-blue-50/40"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                {card.label}
              </span>
              <span className={`text-2xl font-black tabular-nums block mt-1 ${card.tone}`}>
                {card.value}
              </span>
              <span className="text-xs text-slate-600 tabular-nums block mt-0.5">{card.sub}</span>
            </button>
          );
        })}
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {[
          { id: "establishments" as DirectorySubView, label: `Estabelecimentos (${filteredEstablishments.length})`, icon: MapPin },
          { id: "groups" as DirectorySubView, label: `Grupos (${dataset.groups.length})`, icon: Layers },
          { id: "brands" as DirectorySubView, label: `Marcas (${dataset.brands.length})`, icon: Building2 },
          { id: "companies" as DirectorySubView, label: `Empresas PJ (${dataset.companies.length})`, icon: Briefcase },
          { id: "create" as DirectorySubView, label: "Novo Cadastro / Taxonomia", icon: Plus },
          { id: "duplicates" as DirectorySubView, label: `Duplicidades (${indicators.pendingDuplicatesCount})`, icon: Split },
          { id: "batch_import" as DirectorySubView, label: "Importação em Lote", icon: Upload },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subView === tab.id;
          return (
            <button
              type="button"
              key={tab.id}
              onClick={() => setSubView(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                active
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUBVIEW 1: ESTABLISHMENTS & QUALITY FILTER */}
      {subView === "establishments" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar unidade, grupo, empresa, município ou endereço..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm"
              />
            </div>

            <select
              aria-label="Filtrar indicador de qualidade do diretório"
              value={qualityFilter}
              onChange={(e) => setQualityFilter(e.target.value as DirectoryQualityFilter)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold cursor-pointer"
            >
              {QUALITY_FILTER_LABELS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3.5">Estabelecimento / Tipo</th>
                  <th className="p-3.5">Empresa / Grupo</th>
                  <th className="p-3.5">Localização</th>
                  <th className="p-3.5">Situação &amp; Verificação</th>
                  <th className="p-3.5">Pendências</th>
                  <th className="p-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEstablishments.slice(0, 40).map((est) => {
                  const company = companiesById.get(est.companyId);
                  const group = est.businessGroupId ? groupsById.get(est.businessGroupId) : undefined;
                  return (
                    <tr key={est.id} className="hover:bg-slate-50/70 align-top">
                      <td className="p-3.5">
                        <span className="font-bold text-slate-900 block">{est.unitName}</span>
                        <span className="text-xs text-slate-600 block">
                          {est.establishmentType} • {getRelationshipTypeLabel(est.relationshipType)}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <span className="font-semibold text-slate-800 block">
                          {company?.name || est.companyId}
                        </span>
                        {group && (
                          <span className="text-xs text-slate-500 block">Grupo: {group.tradeName}</span>
                        )}
                      </td>
                      <td className="p-3.5">
                        <span className="font-medium text-slate-900 block">
                          {est.city} - {est.state}
                        </span>
                        <span className="text-xs text-slate-500 block">
                          {est.address || "Endereço pendente"}
                        </span>
                        <span className="text-[11px] text-slate-500 tabular-nums block">
                          Mapa:{" "}
                          {est.coordinates
                            ? `${est.coordinates.lat.toFixed(4)}, ${est.coordinates.lng.toFixed(4)} (${est.locationAccuracy})`
                            : "Coordenada pendente"}
                        </span>
                      </td>
                      <td className="p-3.5 space-y-1">
                        <span className="inline-block px-2 py-0.5 rounded-md text-xs font-bold border border-slate-200 bg-slate-50 text-slate-800">
                          {getOperationalStatusLabel(est.operationalStatus)}
                        </span>
                        <span className="block text-xs text-slate-600">
                          {getVerificationStatusLabel(est.verificationStatus)}
                        </span>
                      </td>
                      <td className="p-3.5 text-xs">
                        {(est.pendingFields?.length || 0) === 0 && est.coordinates && est.sourceIds.length > 0 ? (
                          <span className="text-emerald-700 font-bold">Completo</span>
                        ) : (
                          <span className="text-amber-700 font-semibold">
                            {[
                              ...(est.pendingFields || []),
                              ...(!est.coordinates && !(est.pendingFields || []).includes("coordinates")
                                ? ["coordinates"]
                                : []),
                              ...(est.sourceIds.length === 0 && !(est.pendingFields || []).includes("sources")
                                ? ["sources"]
                                : []),
                            ].join(", ")}
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditEstablishment(est)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredEstablishments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500 text-sm">
                      Nenhum estabelecimento encontrado para este indicador ou filtro.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBVIEW 1B: BUSINESS GROUPS MANAGEMENT */}
      {subView === "groups" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar grupo econômico, razão oficial ou setor..."
                value={entitySearchTerm}
                onChange={(e) => setEntitySearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setCreateKind("group");
                setSubView("create");
              }}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Grupo</span>
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3.5">Grupo Econômico</th>
                  <th className="p-3.5">Origem &amp; Setores</th>
                  <th className="p-3.5">Estrutura</th>
                  <th className="p-3.5">Situação &amp; Logo</th>
                  <th className="p-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredGroups.map((grp) => {
                  const estCount = dataset.establishments.filter((e) => e.businessGroupId === grp.id).length;
                  const brandCount = dataset.brands.filter((b) => b.businessGroupId === grp.id).length;
                  return (
                    <tr key={grp.id} className="hover:bg-slate-50/70 align-top">
                      <td className="p-3.5">
                        <span className="font-bold text-slate-900 block">{grp.tradeName}</span>
                        <span className="text-xs text-slate-600 block">{grp.officialName}</span>
                      </td>
                      <td className="p-3.5 text-xs">
                        <span className="font-semibold text-slate-800 block">{grp.originCountry}</span>
                        <span className="text-slate-500 block">{grp.economicSectors.join(", ")}</span>
                      </td>
                      <td className="p-3.5 text-xs tabular-nums">
                        <span className="block font-semibold text-slate-800">{brandCount} marca(s)</span>
                        <span className="block text-slate-500">{estCount} unidade(s)</span>
                      </td>
                      <td className="p-3.5 text-xs space-y-1">
                        <span className="inline-block px-2 py-0.5 rounded-md font-bold bg-slate-100 text-slate-800">
                          {grp.operationalStatus}
                        </span>
                        <span className="block text-slate-600">
                          {grp.officialLogoUrl ? "Logo oficial salvo" : "Logo pendente"}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditGroup(grp)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBVIEW 1C: BRANDS MANAGEMENT */}
      {subView === "brands" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar marca, segmento ou grupo..."
                value={entitySearchTerm}
                onChange={(e) => setEntitySearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setCreateKind("brand");
                setSubView("create");
              }}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Marca</span>
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3.5">Marca</th>
                  <th className="p-3.5">Grupo / Empresa Detentora</th>
                  <th className="p-3.5">Unidades</th>
                  <th className="p-3.5">Status &amp; Logo</th>
                  <th className="p-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBrands.map((br) => {
                  const grp = br.businessGroupId ? groupsById.get(br.businessGroupId) : undefined;
                  const owner = br.ownerCompanyId ? companiesById.get(br.ownerCompanyId) : undefined;
                  const unitCount = dataset.establishments.filter(
                    (e) => e.primaryBrandId === br.id || e.brandIds.includes(br.id)
                  ).length;
                  return (
                    <tr key={br.id} className="hover:bg-slate-50/70 align-top">
                      <td className="p-3.5">
                        <span className="font-bold text-slate-900 block">{br.name}</span>
                        <span className="text-xs text-slate-600 block">{br.segment}</span>
                      </td>
                      <td className="p-3.5 text-xs">
                        <span className="font-semibold text-slate-800 block">
                          {grp ? `Grupo: ${grp.tradeName}` : "Sem grupo vinculado"}
                        </span>
                        <span className="text-slate-500 block">
                          {owner ? `PJ: ${owner.name}` : "Detentora PJ não definida"}
                        </span>
                      </td>
                      <td className="p-3.5 text-xs font-semibold text-slate-800 tabular-nums">
                        {unitCount} unidade(s)
                      </td>
                      <td className="p-3.5 text-xs space-y-1">
                        <span className="inline-block px-2 py-0.5 rounded-md font-bold bg-slate-100 text-slate-800">
                          {br.status}
                        </span>
                        <span className="block text-slate-600">
                          {br.logoUrl ? "Logo oficial salvo" : "Logo pendente"}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditBrand(br)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBVIEW 1D: OPERATING COMPANIES (PJ) MANAGEMENT */}
      {subView === "companies" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar empresa (PJ), CNPJ, município ou grupo..."
                value={entitySearchTerm}
                onChange={(e) => setEntitySearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setCreateKind("company");
                setSubView("create");
              }}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Empresa (PJ)</span>
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3.5">Empresa (PJ) / CNPJ</th>
                  <th className="p-3.5">Grupo Econômico</th>
                  <th className="p-3.5">Sede &amp; Setor</th>
                  <th className="p-3.5">Unidades &amp; Verificação</th>
                  <th className="p-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCompanies.slice(0, 60).map((comp) => {
                  const grp = comp.businessGroupId ? groupsById.get(comp.businessGroupId) : undefined;
                  const unitCount = dataset.establishments.filter((e) => e.companyId === comp.id).length;
                  return (
                    <tr key={comp.id} className="hover:bg-slate-50/70 align-top">
                      <td className="p-3.5">
                        <span className="font-bold text-slate-900 block">{comp.name}</span>
                        <span className="text-xs text-slate-600 font-mono block">
                          {comp.cnpj || "CNPJ pendente de confirmação"}
                        </span>
                      </td>
                      <td className="p-3.5 text-xs">
                        {grp ? (
                          <span className="font-semibold text-slate-800">{grp.tradeName}</span>
                        ) : (
                          <span className="text-slate-500">Operação independente / sem grupo</span>
                        )}
                      </td>
                      <td className="p-3.5 text-xs">
                        <span className="font-medium text-slate-900 block">
                          {comp.cityName} - {comp.state}
                        </span>
                        <span className="text-slate-500 block">
                          {comp.economicSector || comp.segment}
                        </span>
                      </td>
                      <td className="p-3.5 text-xs">
                        <span className="font-semibold text-slate-800 tabular-nums block">
                          {unitCount} unidade(s)
                        </span>
                        <span className="text-slate-500 block">
                          {getVerificationStatusLabel(comp.verificationStatus || "pendente_verificacao")}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditCompany(comp)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBVIEW 2: CREATE GROUP / COMPANY / BRAND / ESTABLISHMENT / TAXONOMY */}
      {subView === "create" && (
        <div className="space-y-4 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-4">
            {[
              { id: "establishment" as const, label: "Novo Estabelecimento", icon: MapPin },
              { id: "company" as const, label: "Nova Empresa (PJ)", icon: Briefcase },
              { id: "group" as const, label: "Novo Grupo Empresarial", icon: Layers },
              { id: "brand" as const, label: "Nova Marca", icon: Building2 },
              { id: "taxonomy" as const, label: "Nova Categoria Econômica", icon: Plus },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => setCreateKind(item.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    createKind === item.id
                      ? "bg-blue-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {createKind === "company" && (
            <form onSubmit={handleCreateCompany} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome / Razão Social (PJ) *</label>
                <input
                  type="text"
                  required
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  placeholder="Ex: Schulz Compressores S.A."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome Comercial</label>
                <input
                  type="text"
                  value={newCompCommercialName}
                  onChange={(e) => setNewCompCommercialName(e.target.value)}
                  placeholder="Ex: Schulz"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">CNPJ (opcional — validado)</label>
                <input
                  type="text"
                  value={newCompCnpj}
                  onChange={(e) => setNewCompCnpj(e.target.value)}
                  placeholder="00.000.000/0001-00 (ou vazio)"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Grupo Empresarial</label>
                <select
                  value={newCompGroupId}
                  onChange={(e) => setNewCompGroupId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="">Sem vínculo de grupo (PJ independente)</option>
                  {dataset.groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.tradeName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">UF Sede *</label>
                <select
                  value={newCompState}
                  onChange={(e) => setNewCompState(e.target.value as UFState)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {VALID_UF_STATES.map((uf) => (
                    <option key={uf} value={uf}>{uf}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Município Sede *</label>
                <input
                  type="text"
                  required
                  value={newCompCity}
                  onChange={(e) => setNewCompCity(e.target.value)}
                  placeholder="Ex: Joinville"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Setor Econômico</label>
                <select
                  value={newCompSector}
                  onChange={(e) => setNewCompSector(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {getAllTaxonomySectors().map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Site Oficial</label>
                <input
                  type="url"
                  value={newCompWebsite}
                  onChange={(e) => setNewCompWebsite(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Descrição Institucional</label>
                <textarea
                  rows={2}
                  value={newCompDescription}
                  onChange={(e) => setNewCompDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  Cadastrar Empresa (PJ)
                </button>
              </div>
            </form>
          )}

          {createKind === "group" && (
            <form onSubmit={handleCreateBusinessGroup} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome Comercial do Grupo *</label>
                <input
                  type="text"
                  required
                  value={grpTradeName}
                  onChange={(e) => setGrpTradeName(e.target.value)}
                  placeholder="Ex: Grupo Dass"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome Oficial</label>
                <input
                  type="text"
                  value={grpOfficialName}
                  onChange={(e) => setGrpOfficialName(e.target.value)}
                  placeholder="Ex: Grupo Dass S.A."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">País de Origem</label>
                <input
                  type="text"
                  value={grpOriginCountry}
                  onChange={(e) => setGrpOriginCountry(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Setor Principal</label>
                <select
                  value={grpSector}
                  onChange={(e) => setGrpSector(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {getAllTaxonomySectors().map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Site Oficial</label>
                <input
                  type="url"
                  value={grpWebsite}
                  onChange={(e) => setGrpWebsite(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Descrição Institucional *</label>
                <textarea
                  rows={3}
                  required
                  value={grpDescription}
                  onChange={(e) => setGrpDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  Salvar Grupo Empresarial
                </button>
              </div>
            </form>
          )}

          {createKind === "brand" && (
            <form onSubmit={handleCreateBrand} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome da Marca *</label>
                <input
                  type="text"
                  required
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Segmento</label>
                <input
                  type="text"
                  required
                  value={brandSegment}
                  onChange={(e) => setBrandSegment(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Grupo Empresarial</label>
                <select
                  value={brandGroupId}
                  onChange={(e) => setBrandGroupId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="">Sem vínculo direto de grupo</option>
                  {dataset.groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.tradeName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Empresa Detentora (PJ)</label>
                <select
                  value={brandOwnerCompanyId}
                  onChange={(e) => setBrandOwnerCompanyId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="">Não definida</option>
                  {dataset.companies.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Descrição da Marca *</label>
                <textarea
                  rows={2}
                  required
                  value={brandDescription}
                  onChange={(e) => setBrandDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  Salvar Marca
                </button>
              </div>
            </form>
          )}

          {createKind === "establishment" && (
            <form onSubmit={handleCreateEstablishment} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome da Unidade / Estabelecimento *</label>
                <input
                  type="text"
                  required
                  value={newEstName}
                  onChange={(e) => setNewEstName(e.target.value)}
                  placeholder="Ex: Centro de Distribuição Sul"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Empresa Operadora (PJ) *</label>
                <select
                  required
                  value={newEstCompanyId}
                  onChange={(e) => setNewEstCompanyId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {dataset.companies.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Grupo Empresarial</label>
                <select
                  value={newEstGroupId}
                  onChange={(e) => setNewEstGroupId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="">Sem grupo vinculado</option>
                  {dataset.groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.tradeName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Marca Principal</label>
                <select
                  value={newEstBrandId}
                  onChange={(e) => setNewEstBrandId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="">Sem marca vinculada</option>
                  {dataset.brands.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Vínculo Operacional</label>
                <select
                  value={newEstRelationship}
                  onChange={(e) => setNewEstRelationship(e.target.value as OperationRelationshipType)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="propria">Unidade própria</option>
                  <option value="franquia">Franquia</option>
                  <option value="revendedor">Revendedor</option>
                  <option value="distribuidor">Distribuidor</option>
                  <option value="terceirizada">Terceirizada</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Categoria do Estabelecimento</label>
                <select
                  value={newEstCategoryGroup}
                  onChange={(e) => {
                    const next = e.target.value as EstablishmentCategoryGroup;
                    setNewEstCategoryGroup(next);
                    const firstType =
                      ESTABLISHMENT_TYPE_CATALOG.find((c) => c.categoryGroup === next)?.types[0] ||
                      "Outro estabelecimento";
                    setNewEstType(firstType);
                  }}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {ESTABLISHMENT_TYPE_CATALOG.map((cat) => (
                    <option key={cat.categoryGroup} value={cat.categoryGroup}>{cat.groupLabel}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tipo Específico</label>
                <select
                  value={newEstType}
                  onChange={(e) => setNewEstType(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {availableTypesForCategory.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Setor Econômico</label>
                <select
                  value={newEstSector}
                  onChange={(e) => {
                    setNewEstSector(e.target.value);
                    const segs = getSegmentsForSector(e.target.value);
                    if (segs[0]) setNewEstSegment(segs[0]);
                  }}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {getAllTaxonomySectors().map((sec) => (
                    <option key={sec} value={sec}>{sec}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Segmento</label>
                <select
                  value={newEstSegment}
                  onChange={(e) => setNewEstSegment(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {availableSegmentsForSector.map((seg) => (
                    <option key={seg} value={seg}>{seg}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">UF *</label>
                <select
                  value={newEstState}
                  onChange={(e) => setNewEstState(e.target.value as UFState)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {VALID_UF_STATES.map((uf) => (
                    <option key={uf} value={uf}>{uf}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Município *</label>
                <input
                  type="text"
                  required
                  value={newEstCity}
                  onChange={(e) => setNewEstCity(e.target.value)}
                  placeholder="Ex: Joinville"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Endereço Público (deixe vazio se pendente)</label>
                <input
                  type="text"
                  value={newEstAddress}
                  onChange={(e) => setNewEstAddress(e.target.value)}
                  placeholder="Rua, número - Bairro"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Latitude</label>
                  <input
                    type="text"
                    value={newEstLat}
                    onChange={(e) => setNewEstLat(e.target.value)}
                    placeholder="-26.3045"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Longitude</label>
                  <input
                    type="text"
                    value={newEstLng}
                    onChange={(e) => setNewEstLng(e.target.value)}
                    placeholder="-48.8487"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Situação Operacional</label>
                <select
                  value={newEstStatus}
                  onChange={(e) => setNewEstStatus(e.target.value as EstablishmentOperationalStatus)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="ativo">Ativo</option>
                  <option value="em_implantacao">Em implantação</option>
                  <option value="temporariamente_fechado">Temporariamente fechado</option>
                  <option value="encerrado">Encerrado</option>
                  <option value="pendente_confirmacao">Pendente de confirmação</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Verificação</label>
                <select
                  value={newEstVerification}
                  onChange={(e) => setNewEstVerification(e.target.value as VerificationStatus)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="pendente_verificacao">Pendente de verificação</option>
                  <option value="parcialmente_confirmado">Parcialmente confirmado</option>
                  <option value="confirmado_registro_publico">Confirmado por registro público</option>
                  <option value="confirmado_fonte_oficial">Confirmado por fonte oficial</option>
                </select>
              </div>
              <div className="md:col-span-3 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  Cadastrar Estabelecimento
                </button>
              </div>
            </form>
          )}

          {createKind === "taxonomy" && (
            <form onSubmit={handleCreateTaxonomyNode} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nível na Taxonomia</label>
                <select
                  value={taxLevel}
                  onChange={(e) => setTaxLevel(e.target.value as TaxonomyLevel)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="sector">Setor</option>
                  <option value="segment">Segmento</option>
                  <option value="specialty">Especialidade</option>
                  <option value="product_service">Produto / Serviço</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome da Categoria *</label>
                <input
                  type="text"
                  required
                  value={taxName}
                  onChange={(e) => setTaxName(e.target.value)}
                  placeholder="Ex: Energia Solar Fotovoltaica"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Setor / Nó Pai (opcional)</label>
                <input
                  type="text"
                  value={taxParent}
                  onChange={(e) => setTaxParent(e.target.value)}
                  placeholder="Ex: Indústria"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">CNAEs relacionados (vírgula)</label>
                <input
                  type="text"
                  value={taxCnaes}
                  onChange={(e) => setTaxCnaes(e.target.value)}
                  placeholder="Ex: 3511-5/01"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  Registrar Nó Personalizado
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* SUBVIEW 3: §23 DUPLICATES REVIEW QUEUE */}
      {subView === "duplicates" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 text-xs sm:text-sm text-amber-950 flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Política de Prevenção contra Mesclagem Indevida:</strong> O sistema nunca funde empresas, marcas ou unidades automaticamente. Filiais com a mesma raiz de CNPJ, franqueados ou unidades no mesmo complexo permanecem separados até decisão explícita do administrador.
            </div>
          </div>

          {dataset.duplicates.length === 0 ? (
            <div className="p-10 rounded-2xl border border-slate-200 bg-white text-center space-y-2">
              <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
              <p className="font-bold text-slate-900">Nenhum alerta de duplicidade encontrado.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {dataset.duplicates.map((dup) => (
                <div
                  key={dup.id}
                  className={`p-5 rounded-2xl border space-y-3 ${
                    dup.status === "pendente_revisao"
                      ? "border-amber-300 bg-white"
                      : "border-slate-200 bg-slate-50/60"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md text-xs font-bold uppercase bg-slate-100 border border-slate-200 text-slate-800">
                        {dup.entityType}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-amber-100 text-amber-900">
                        Confiança: {dup.confidence}
                      </span>
                      <span className="text-xs text-slate-500">
                        Critérios: {dup.matchReasons.join(", ")}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-slate-700">
                      Status: {dup.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-[11px] font-bold uppercase text-slate-500 block">
                        Registro A ({dup.primaryId})
                      </span>
                      <strong className="text-slate-900">{dup.primaryLabel}</strong>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-[11px] font-bold uppercase text-slate-500 block">
                        Registro B ({dup.candidateId})
                      </span>
                      <strong className="text-slate-900">{dup.candidateLabel}</strong>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700">{dup.notes}</p>

                  {dup.status === "pendente_revisao" && (
                    <div className="space-y-2.5 pt-2 border-t border-slate-100">
                      <input
                        type="text"
                        placeholder="Observação / justificativa da auditoria (obrigatória para unificação manual)..."
                        value={dupNotesById[dup.id] || ""}
                        onChange={(e) =>
                          setDupNotesById((prev) => ({ ...prev, [dup.id]: e.target.value }))
                        }
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm"
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleResolveDuplicate(dup, "separados_confirmado")}
                          className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Split className="w-3.5 h-3.5" />
                          <span>Manter separados</span>
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleResolveDuplicate(dup, "fundido_manual")}
                          className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <GitMerge className="w-3.5 h-3.5" />
                          <span>Confirmar unificação manual</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 4: §25 BATCH IMPORT (JSON & CSV DRY-RUN + PREVIEW + EXECUTION) */}
      {subView === "batch_import" && (
        <div className="space-y-5 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-blue-600" />
                <span>Importação em Lote Estruturada com Validação Prévia (Dry-Run)</span>
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Valida campos obrigatórios, limites geográficos do Brasil, vínculos com empresas/grupos/marcas, possíveis duplicidades e pendências antes de gravar.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setImportFormat("json");
                  setImportRawText(BATCH_IMPORT_JSON_TEMPLATE);
                  setImportPlan(null);
                  setImportReport(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"
              >
                Carregar Modelo JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportFormat("csv");
                  setImportRawText(BATCH_IMPORT_CSV_TEMPLATE);
                  setImportPlan(null);
                  setImportReport(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"
              >
                Carregar Modelo CSV
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="inline-flex rounded-xl border border-slate-300 p-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setImportFormat("json")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  importFormat === "json" ? "bg-slate-900 text-white" : "text-slate-700"
                }`}
              >
                JSON
              </button>
              <button
                type="button"
                onClick={() => setImportFormat("csv")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  importFormat === "csv" ? "bg-slate-900 text-white" : "text-slate-700"
                }`}
              >
                CSV
              </button>
            </div>

            <label className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer inline-flex items-center gap-2">
              <Upload className="w-3.5 h-3.5" />
              <span>Importar arquivo (.json / .csv)</span>
              <input
                type="file"
                accept=".json,.csv,application/json,text/csv"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          <textarea
            aria-label="Conteúdo para importação em lote"
            rows={8}
            value={importRawText}
            onChange={(e) => {
              setImportRawText(e.target.value);
              setImportPlan(null);
            }}
            placeholder={
              importFormat === "json"
                ? 'Cole aqui o JSON estruturado (ex: { "establishments": [...] })'
                : "Cole aqui o CSV com cabeçalho..."
            }
            className="w-full p-4 rounded-xl border border-slate-300 bg-slate-50 font-mono text-xs text-slate-900 focus:bg-white"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleValidateBatchImport}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer"
            >
              Validar Lote e Gerar Prévia (Dry-Run)
            </button>

            {importPlan?.canCommit && (
              <button
                type="button"
                disabled={saving}
                onClick={handleCommitBatchImport}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? "Importando..." : "Confirmar e Executar Importação"}
              </button>
            )}
          </div>

          {/* Dry-Run Preview Results */}
          {importPlan && (
            <div className="space-y-4 pt-4 border-t border-slate-200">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold uppercase text-slate-500 block">Novos / Atualizações</span>
                  <span className="text-lg font-black text-slate-900 tabular-nums">
                    {importPlan.summary.newRecords} novos / {importPlan.summary.updatedRecords} atualiz.
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold uppercase text-slate-500 block">Erros Impeditivos</span>
                  <span className={`text-lg font-black tabular-nums ${importPlan.summary.errorsCount > 0 ? "text-rose-700" : "text-emerald-700"}`}>
                    {importPlan.summary.errorsCount}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold uppercase text-slate-500 block">Alertas / Incompletos</span>
                  <span className="text-lg font-black text-amber-700 tabular-nums">
                    {importPlan.summary.warningsCount} ({importPlan.summary.incompleteCount} incompletos)
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold uppercase text-slate-500 block">Duplicidades</span>
                  <span className="text-lg font-black text-slate-900 tabular-nums">
                    {importPlan.summary.duplicatesDetected}
                  </span>
                </div>
              </div>

              {importPlan.issues.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Diagnóstico Linha a Linha
                  </h4>
                  <div className="max-h-60 overflow-y-auto space-y-1.5">
                    {importPlan.issues.map((issue, idx) => (
                      <div
                        key={`${issue.line}-${issue.code}-${idx}`}
                        className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                          issue.severity === "error"
                            ? "border-rose-300 bg-rose-50 text-rose-900"
                            : "border-amber-200 bg-amber-50 text-amber-900"
                        }`}
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <strong>
                            Linha {issue.line} ({issue.recordLabel}):
                          </strong>{" "}
                          {issue.message}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {importPlan.previewChanges.length > 0 && (
                <div className="rounded-xl border border-slate-200 overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 uppercase font-bold border-b border-slate-200">
                      <tr>
                        <th className="p-2.5">Ação</th>
                        <th className="p-2.5">Entidade</th>
                        <th className="p-2.5">ID / Registro</th>
                        <th className="p-2.5">Pendências Explícitas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importPlan.previewChanges.map((ch) => (
                        <tr key={`${ch.entityType}-${ch.id}`}>
                          <td className="p-2.5 font-bold">
                            {ch.action === "create" ? (
                              <span className="text-emerald-700">CRIAR</span>
                            ) : (
                              <span className="text-blue-700">ATUALIZAR</span>
                            )}
                          </td>
                          <td className="p-2.5">{ch.entityType}</td>
                          <td className="p-2.5 font-semibold text-slate-900">
                            {ch.label} <span className="font-mono text-slate-500">({ch.id})</span>
                          </td>
                          <td className="p-2.5">
                            {ch.pendingFields.length > 0 ? ch.pendingFields.join(", ") : "Completo"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {importReport && (
            <div className="p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-950 space-y-1 text-xs sm:text-sm">
              <strong className="block">Relatório Final de Importação Executada</strong>
              <p className="tabular-nums">
                Criados: {importReport.createdCount} • Atualizados: {importReport.updatedCount} • Eventos de histórico gerados: {importReport.historyEventsGenerated} • Alertas de duplicidade: {importReport.duplicateAlertsCreated} • Registros com pendências explícitas: {importReport.incompleteRecordsCount}
              </p>
            </div>
          )}
        </div>
      )}

      {/* MODAL DE EDIÇÃO DE ESTABELECIMENTO (§24) */}
      {editingEst && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingEst(null)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 max-w-3xl w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">
                  Editar Estabelecimento
                </h3>
                <p className="text-xs text-slate-600 font-mono">{editingEst.id}</p>
              </div>
              <button
                type="button"
                aria-label="Fechar edição"
                onClick={() => setEditingEst(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditEstablishment} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nome da Unidade *</label>
                  <input
                    type="text"
                    required
                    value={editUnitName}
                    onChange={(e) => setEditUnitName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Situação Operacional</label>
                  <select
                    aria-label="Situação operacional do estabelecimento"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as EstablishmentOperationalStatus)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="ativo">Ativo</option>
                    <option value="em_implantacao">Em implantação</option>
                    <option value="temporariamente_fechado">Temporariamente fechado</option>
                    <option value="encerrado">Encerrado</option>
                    <option value="desativado">Desativado</option>
                    <option value="situacao_desconhecida">Situação desconhecida</option>
                    <option value="pendente_confirmacao">Pendente de confirmação</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Status de Verificação</label>
                  <select
                    aria-label="Status de verificação do estabelecimento"
                    value={editVerification}
                    onChange={(e) => setEditVerification(e.target.value as VerificationStatus)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="confirmado_fonte_oficial">Confirmado por fonte oficial</option>
                    <option value="confirmado_registro_publico">Confirmado por registro público</option>
                    <option value="confirmado_fontes_independentes">Confirmado por fontes independentes</option>
                    <option value="parcialmente_confirmado">Parcialmente confirmado</option>
                    <option value="pendente_verificacao">Pendente de verificação</option>
                    <option value="informacao_historica">Informação histórica</option>
                    <option value="informacao_divergente">Informação divergente</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Abertura / Início (opcional)</label>
                  <input
                    type="text"
                    value={editOpenedAt}
                    onChange={(e) => setEditOpenedAt(e.target.value)}
                    placeholder="AAAA ou AAAA-MM-DD"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Encerramento (opcional)</label>
                  <input
                    type="text"
                    value={editClosedAt}
                    onChange={(e) => setEditClosedAt(e.target.value)}
                    placeholder="AAAA ou AAAA-MM-DD"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tipos Secundários (separados por vírgula)</label>
                  <input
                    type="text"
                    value={editSecondaryTypesText}
                    onChange={(e) => setEditSecondaryTypesText(e.target.value)}
                    placeholder="Ex: Centro administrativo, Escritório de engenharia"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Endereço Completo</label>
                  <input
                    type="text"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    placeholder="Deixe vazio se ainda não confirmado"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Latitude (Brasil)</label>
                  <input
                    type="text"
                    value={editLat}
                    onChange={(e) => setEditLat(e.target.value)}
                    placeholder="Ex: -26.3045"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Longitude (Brasil)</label>
                  <input
                    type="text"
                    value={editLng}
                    onChange={(e) => setEditLng(e.target.value)}
                    placeholder="Ex: -48.8487"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Precisão Geográfica</label>
                  <select
                    value={editAccuracy}
                    onChange={(e) => setEditAccuracy(e.target.value as LocationAccuracy)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="exata">Exata (endereço confirmado)</option>
                    <option value="aproximada">Aproximada (município / polo)</option>
                    <option value="pendente">Pendente (sem marcador no mapa)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Adicionar Atividade Secundária (opcional)</label>
                  <input
                    type="text"
                    value={editSecondaryActivityName}
                    onChange={(e) => setEditSecondaryActivityName(e.target.value)}
                    placeholder="Ex: Centro de engenharia e testes"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                {editSecondaryActivityName.trim() && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">Função Operacional da Atividade Secundária</label>
                    <input
                      type="text"
                      value={editSecondaryActivityRoleDesc}
                      onChange={(e) => setEditSecondaryActivityRoleDesc(e.target.value)}
                      placeholder="Ex: Desenvolvimento e ensaios de laboratório"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nova Fonte Pública (opcional)</label>
                  <input
                    type="text"
                    value={editSourceName}
                    onChange={(e) => setEditSourceName(e.target.value)}
                    placeholder="Ex: Comunicado Oficial / Receita Federal"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">URL da Fonte</label>
                  <input
                    type="url"
                    value={editSourceUrl}
                    onChange={(e) => setEditSourceUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              {/* Atividades já vinculadas */}
              {(() => {
                const unitActs = dataset.activities.filter((a) => a.establishmentId === editingEst.id);
                if (unitActs.length === 0) return null;
                return (
                  <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 space-y-1.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600 block">
                      Atividades vinculadas ({unitActs.length})
                    </span>
                    {unitActs.map((act) => (
                      <div key={act.id} className="text-xs text-slate-800 flex items-center justify-between gap-2">
                        <span>
                          <strong>[{act.role === "principal" ? "Principal" : "Secundária"}]</strong>{" "}
                          {act.activityName}
                        </span>
                        {act.cnaeCode && <span className="font-mono text-slate-500">CNAE {act.cnaeCode}</span>}
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* Fotografias reais verificadas */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Camera className="w-4 h-4 text-blue-600" />
                  <span>Fotografias verificadas da unidade ({editPhotos.length})</span>
                </div>
                {editPhotos.length > 0 && (
                  <div className="space-y-1.5">
                    {editPhotos.map((ph) => (
                      <div
                        key={ph.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-slate-200 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900">[{ph.category}]</span>{" "}
                          <span className="text-slate-700">{ph.description}</span>
                          <span className="block text-[11px] text-slate-500 truncate">
                            {ph.sourceName} • {ph.url}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setEditPhotos((prev) => prev.filter((item) => item.id !== ph.id))
                          }
                          aria-label={`Remover foto ${ph.description}`}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    aria-label="Categoria da fotografia"
                    value={photoCat}
                    onChange={(e) => setPhotoCat(e.target.value as EstablishmentPhoto["category"])}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                  >
                    <option value="fachada">Fachada</option>
                    <option value="fabrica">Fábrica</option>
                    <option value="centro_distribuicao">Centro de distribuição</option>
                    <option value="loja">Loja</option>
                    <option value="escritorio">Escritório</option>
                    <option value="laboratorio">Laboratório</option>
                    <option value="instalacoes">Instalações</option>
                    <option value="entrada">Entrada</option>
                    <option value="atendimento">Atendimento</option>
                  </select>
                  <input
                    type="url"
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                    placeholder="URL HTTPS real da foto (nunca placeholder)"
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="text"
                    value={photoDesc}
                    onChange={(e) => setPhotoDesc(e.target.value)}
                    placeholder="Descrição objetiva do que a foto mostra"
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={photoSource}
                      onChange={(e) => setPhotoSource(e.target.value)}
                      placeholder="Fonte / Autoria institucional"
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddEstablishmentPhoto}
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer shrink-0"
                    >
                      Anexar
                    </button>
                  </div>
                </div>
              </div>

              {/* Registro manual de evento histórico */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <History className="w-4 h-4 text-blue-600" />
                  <span>Registrar marco histórico manual (opcional)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    aria-label="Tipo de evento histórico"
                    value={manualHistType}
                    onChange={(e) =>
                      setManualHistType(e.target.value as EstablishmentHistoryEventType)
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                  >
                    <option value="correcao_cadastral">Correção cadastral</option>
                    <option value="abertura">Abertura / Inauguração</option>
                    <option value="inicio_atividades">Início de atividades</option>
                    <option value="encerramento">Encerramento</option>
                    <option value="mudanca_endereco">Mudança de endereço</option>
                    <option value="aquisicao">Aquisição</option>
                    <option value="incorporacao">Incorporação</option>
                    <option value="desmembramento">Desmembramento</option>
                    <option value="reestruturacao">Reestruturação</option>
                  </select>
                  <input
                    type="text"
                    value={manualHistDate}
                    onChange={(e) => setManualHistDate(e.target.value)}
                    placeholder="Data (AAAA-MM-DD ou AAAA)"
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={manualHistSourceLabel}
                    onChange={(e) => setManualHistSourceLabel(e.target.value)}
                    placeholder="Fonte de comprovação"
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="text"
                    value={manualHistNotes}
                    onChange={(e) => setManualHistNotes(e.target.value)}
                    placeholder="Descrição do marco histórico (ex: Expansão fabril confirmada em relatório anual)..."
                    className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingEst(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Salvando..." : "Salvar Alterações e Histórico"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE EDIÇÃO DE GRUPO ECONÔMICO */}
      {editingGroup && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingGroup(null)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Editar Grupo Empresarial</h3>
                <p className="text-xs text-slate-600 font-mono">{editingGroup.id}</p>
              </div>
              <button
                type="button"
                aria-label="Fechar edição de grupo"
                onClick={() => setEditingGroup(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditGroup} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome Comercial *</label>
                <input
                  type="text"
                  required
                  value={editGrpTradeName}
                  onChange={(e) => setEditGrpTradeName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome Oficial *</label>
                <input
                  type="text"
                  required
                  value={editGrpOfficialName}
                  onChange={(e) => setEditGrpOfficialName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">País de Origem</label>
                <input
                  type="text"
                  value={editGrpOriginCountry}
                  onChange={(e) => setEditGrpOriginCountry(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Situação Operacional</label>
                <select
                  value={editGrpStatus}
                  onChange={(e) => setEditGrpStatus(e.target.value as BusinessGroup["operationalStatus"])}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="ativo">Ativo</option>
                  <option value="em_reestruturacao">Em reestruturação</option>
                  <option value="incorporado">Incorporado</option>
                  <option value="encerrado">Encerrado</option>
                  <option value="pendente_verificacao">Pendente de verificação</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Verificação</label>
                <select
                  value={editGrpVerification}
                  onChange={(e) => setEditGrpVerification(e.target.value as VerificationStatus)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="confirmado_fonte_oficial">Confirmado por fonte oficial</option>
                  <option value="confirmado_registro_publico">Confirmado por registro público</option>
                  <option value="confirmado_fontes_independentes">Confirmado por fontes independentes</option>
                  <option value="parcialmente_confirmado">Parcialmente confirmado</option>
                  <option value="pendente_verificacao">Pendente de verificação</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Site Oficial</label>
                <input
                  type="url"
                  value={editGrpWebsite}
                  onChange={(e) => setEditGrpWebsite(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">URL do Logo Oficial (HTTPS ou vazio)</label>
                <input
                  type="url"
                  value={editGrpLogoUrl}
                  onChange={(e) => setEditGrpLogoUrl(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Descrição Institucional *</label>
                <textarea
                  rows={2}
                  required
                  value={editGrpDescription}
                  onChange={(e) => setEditGrpDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Resumo Histórico (opcional)</label>
                <textarea
                  rows={2}
                  value={editGrpHistorySummary}
                  onChange={(e) => setEditGrpHistorySummary(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingGroup(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  Salvar Grupo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE EDIÇÃO DE MARCA */}
      {editingBrand && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingBrand(null)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Editar Marca</h3>
                <p className="text-xs text-slate-600 font-mono">{editingBrand.id}</p>
              </div>
              <button
                type="button"
                aria-label="Fechar edição de marca"
                onClick={() => setEditingBrand(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditBrand} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome da Marca *</label>
                <input
                  type="text"
                  required
                  value={editBrName}
                  onChange={(e) => setEditBrName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Segmento *</label>
                <input
                  type="text"
                  required
                  value={editBrSegment}
                  onChange={(e) => setEditBrSegment(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Grupo Econômico</label>
                <select
                  value={editBrGroupId}
                  onChange={(e) => setEditBrGroupId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="">Sem vínculo de grupo</option>
                  {dataset.groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.tradeName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Empresa Detentora (PJ)</label>
                <select
                  value={editBrOwnerCompanyId}
                  onChange={(e) => setEditBrOwnerCompanyId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="">Não definida</option>
                  {dataset.companies.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Status da Marca</label>
                <select
                  value={editBrStatus}
                  onChange={(e) => setEditBrStatus(e.target.value as Brand["status"])}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="ativa">Ativa</option>
                  <option value="licenciada">Licenciada</option>
                  <option value="descontinuada">Descontinuada</option>
                  <option value="pendente_verificacao">Pendente de verificação</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Verificação</label>
                <select
                  value={editBrVerification}
                  onChange={(e) => setEditBrVerification(e.target.value as VerificationStatus)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="confirmado_fonte_oficial">Confirmado por fonte oficial</option>
                  <option value="confirmado_registro_publico">Confirmado por registro público</option>
                  <option value="parcialmente_confirmado">Parcialmente confirmado</option>
                  <option value="pendente_verificacao">Pendente de verificação</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Site Oficial</label>
                <input
                  type="url"
                  value={editBrWebsite}
                  onChange={(e) => setEditBrWebsite(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">URL do Logo Oficial</label>
                <input
                  type="url"
                  value={editBrLogoUrl}
                  onChange={(e) => setEditBrLogoUrl(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Produtos / Serviços (vírgula)</label>
                <input
                  type="text"
                  value={editBrProductsText}
                  onChange={(e) => setEditBrProductsText(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Descrição *</label>
                <textarea
                  rows={2}
                  required
                  value={editBrDescription}
                  onChange={(e) => setEditBrDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingBrand(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  Salvar Marca
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE EDIÇÃO DE EMPRESA OPERADORA (PJ) */}
      {editingCompany && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingCompany(null)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Editar Empresa Operadora (PJ)</h3>
                <p className="text-xs text-slate-600 font-mono">{editingCompany.id}</p>
              </div>
              <button
                type="button"
                aria-label="Fechar edição de empresa"
                onClick={() => setEditingCompany(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditCompany} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome / Razão Social *</label>
                <input
                  type="text"
                  required
                  value={editCompName}
                  onChange={(e) => setEditCompName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nome Comercial</label>
                <input
                  type="text"
                  value={editCompCommercialName}
                  onChange={(e) => setEditCompCommercialName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">CNPJ (validado)</label>
                <input
                  type="text"
                  value={editCompCnpj}
                  onChange={(e) => setEditCompCnpj(e.target.value)}
                  placeholder="00.000.000/0001-00"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Grupo Econômico</label>
                <select
                  value={editCompGroupId}
                  onChange={(e) => setEditCompGroupId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="">Operação independente (sem grupo)</option>
                  {dataset.groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.tradeName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">UF Sede *</label>
                <select
                  value={editCompState}
                  onChange={(e) => setEditCompState(e.target.value as UFState)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {VALID_UF_STATES.map((uf) => (
                    <option key={uf} value={uf}>{uf}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Município Sede *</label>
                <input
                  type="text"
                  required
                  value={editCompCity}
                  onChange={(e) => setEditCompCity(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Setor Econômico</label>
                <select
                  value={editCompSector}
                  onChange={(e) => setEditCompSector(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {getAllTaxonomySectors().map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Verificação</label>
                <select
                  value={editCompVerification}
                  onChange={(e) => setEditCompVerification(e.target.value as VerificationStatus)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="confirmado_fonte_oficial">Confirmado por fonte oficial</option>
                  <option value="confirmado_registro_publico">Confirmado por registro público</option>
                  <option value="parcialmente_confirmado">Parcialmente confirmado</option>
                  <option value="pendente_verificacao">Pendente de verificação</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Site Oficial</label>
                <input
                  type="url"
                  value={editCompWebsite}
                  onChange={(e) => setEditCompWebsite(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Descrição</label>
                <textarea
                  rows={2}
                  value={editCompDescription}
                  onChange={(e) => setEditCompDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingCompany(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  Salvar Empresa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE UNIFICAÇÃO MANUAL AUDITÁVEL (§23) */}
      {mergingCandidate && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => setMergingCandidate(null)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 max-w-2xl w-full p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">
                  Unificação Manual de Duplicidade
                </h3>
                <p className="text-xs text-slate-600">
                  Selecione qual registro permanecerá ativo; o registro incorporado terá seus vínculos transferidos e ficará com situação histórica.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar modal de unificação"
                onClick={() => setMergingCandidate(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExecuteManualMerge} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { id: mergingCandidate.primaryId, label: mergingCandidate.primaryLabel, tag: "Registro A" },
                  { id: mergingCandidate.candidateId, label: mergingCandidate.candidateLabel, tag: "Registro B" },
                ].map((opt) => {
                  const selected = mergeKeepId === opt.id;
                  return (
                    <label
                      key={opt.id}
                      className={`p-3.5 rounded-2xl border cursor-pointer transition-colors block ${
                        selected
                          ? "border-blue-600 bg-blue-50/50"
                          : "border-slate-200 bg-slate-50 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="mergeKeepId"
                          checked={selected}
                          onChange={() => setMergeKeepId(opt.id)}
                        />
                        <span className="text-xs font-bold uppercase text-slate-500">
                          {opt.tag} • Manter como principal
                        </span>
                      </div>
                      <strong className="block text-sm text-slate-900 mt-1">{opt.label}</strong>
                      <span className="text-[11px] font-mono text-slate-500">{opt.id}</span>
                    </label>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Fonte / Documento de Confirmação
                </label>
                <input
                  type="text"
                  required
                  value={mergeSourceLabel}
                  onChange={(e) => setMergeSourceLabel(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Justificativa Auditável da Unificação (mín. 8 caracteres) *
                </label>
                <textarea
                  rows={3}
                  required
                  value={mergeJustification}
                  onChange={(e) => setMergeJustification(e.target.value)}
                  placeholder="Informe quais documentos/CNPJs/endereços confirmam que se trata da mesma entidade..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMergingCandidate(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Executando..." : "Executar Unificação e Gravar Histórico"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
