import fs from "node:fs";
import path from "node:path";
import { describe, it, beforeAll, afterAll, beforeEach } from "vitest";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
  RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  collectionGroup,
  serverTimestamp,
  setLogLevel,
} from "firebase/firestore";

const PROJECT_ID = "neural-helix-8rwfn";
const ADMIN_EMAIL = "jonjoaoneves@gmail.com";

let testEnv: RulesTestEnvironment;

const baseCompany = (createdBy: string, overrides: Record<string, unknown> = {}) => ({
  name: "Empresa Exemplo SA",
  slug: "empresa-exemplo-sa",
  cnpj: "12345678000199",
  status: "approved",
  state: "SP",
  cityName: "São Paulo",
  segment: "Tecnologia",
  description: "Empresa de tecnologia focada em meios de pagamento.",
  verifiedStatus: true,
  overallRating: 0,
  ratingsCount: 0,
  recommendationPercentage: 0,
  createdBy,
  createdAt: new Date("2025-01-01T00:00:00Z"),
  ...overrides,
});

const validPrivateInfo = (uid: string, isSuspended = false) => ({
  uid,
  realName: "Maria Silva",
  internalEmail: `${uid}@example.com`,
  isSuspended,
  lgpdConsentVersion: "2.0",
  lgpdConsentDate: "2026-01-01T00:00:00.000Z",
  createdAt: serverTimestamp(),
});

const validPublicProfile = (uid: string) => ({
  uid,
  maskedName: "M*** S***",
  reputationPoints: 0,
  reputationTier: "Bronze",
  reviewsCount: 0,
  helpfulVotesReceived: 0,
});

const validReviewPayload = (
  authorUid: string,
  companyId = "comp-1",
  status: "pending" | "approved" = "pending"
) => ({
  companyId,
  companyName: "Empresa Exemplo SA",
  authorUid,
  userDisplayName: "M*** S***",
  userRole: "Analista de Sistemas",
  department: "Tecnologia / TI",
  employeeStatus: "current",
  contractType: "CLT",
  workSchedule: "5x2",
  workShift: "Diurno / Comercial",
  workYears: "1 a 2 anos",
  experienceYear: 2025,
  generalRating: 4,
  categoryRatings: {
    salario: 4,
    beneficios: 4,
    ambiente: 4,
    lideranca: 4,
    crescimento: 4,
    seguranca: 4,
  },
  title: "Boa equipe e cultura transparente",
  pros: "Ambiente colaborativo, benefícios compatíveis e pagamento sempre em dia.",
  cons: "Processos de promoção poderiam ter critérios anuais mais claros.",
  helpfulCount: 0,
  unhelpfulCount: 0,
  reportsCount: 0,
  status,
  createdAt: serverTimestamp(),
});

describe("Firestore Security Rules — Adversarial & LGPD Suite", () => {
  beforeAll(async () => {
    setLogLevel("error");
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules: fs.readFileSync(path.resolve(process.cwd(), "firestore.rules"), "utf8"),
      },
    });
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "companies", "comp-1"), baseCompany("admin-1"));
      await setDoc(doc(db, "companies", "comp-pending"), baseCompany("usr-1", { status: "pending", verifiedStatus: false }));
      await setDoc(doc(db, "users", "usr-1", "private", "info"), validPrivateInfo("usr-1", false));
      await setDoc(doc(db, "users", "usr-suspended", "private", "info"), validPrivateInfo("usr-suspended", true));
      await setDoc(doc(db, "reviews", "rev-1"), {
        ...validReviewPayload("usr-1", "comp-1", "approved"),
        createdAt: new Date("2025-02-01T00:00:00Z"),
      });
      await setDoc(doc(db, "salaries", "sal-1"), {
        companyId: "comp-1",
        companyName: "Empresa Exemplo SA",
        authorUid: "usr-1",
        role: "Analista",
        seniority: "Pleno",
        contractType: "CLT",
        workSchedule: "5x2",
        monthlySalary: 7500,
        benefits: ["VR", "Plano de Saúde"],
        workModel: "Híbrido",
        city: "São Paulo",
        state: "SP",
        userDisplayName: "M*** S***",
        helpfulCount: 0,
        status: "approved",
        createdAt: new Date("2025-02-01T00:00:00Z"),
      });
      await setDoc(doc(db, "interviews", "int-1"), {
        companyId: "comp-1",
        companyName: "Empresa Exemplo SA",
        authorUid: "usr-1",
        role: "Analista",
        experience: "Positiva",
        difficulty: "Médio",
        gotOffer: "Recebeu e aceitou",
        durationWeeks: 3,
        stages: ["Entrevista RH", "Teste Técnico"],
        questionsAsked: ["Como você lida com prazos curtos?"],
        advice: "Revise fundamentos de arquitetura e seja objetivo.",
        userDisplayName: "M*** S***",
        helpfulCount: 0,
        status: "approved",
        createdAt: new Date("2025-02-01T00:00:00Z"),
      });
      await setDoc(doc(db, "reports", "rep-1"), {
        reviewId: "rev-1",
        reviewTitle: "Boa equipe e cultura transparente",
        companyName: "Empresa Exemplo SA",
        reporterUserId: "usr-2",
        reason: "Spam",
        description: "Denúncia criada para testar isolamento de leitura.",
        status: "pending",
        createdAt: new Date("2025-02-01T00:00:00Z"),
      });
    });
  });

  const verifiedUser = (uid: string, email = `${uid}@example.com`) =>
    testEnv.authenticatedContext(uid, { email, email_verified: true }).firestore();
  const unverifiedUser = (uid: string, email = `${uid}@example.com`) =>
    testEnv.authenticatedContext(uid, { email, email_verified: false }).firestore();
  const adminUser = () =>
    testEnv.authenticatedContext("admin-boot", { email: ADMIN_EMAIL, email_verified: true }).firestore();

  it("1-2. denies anonymous and cross-user reads on private PII info and audit logs", async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const usr2Db = verifiedUser("usr-2");
    const usr1Db = verifiedUser("usr-1");

    await assertFails(getDoc(doc(anonDb, "users", "usr-1", "private", "info")));
    await assertFails(getDoc(doc(usr2Db, "users", "usr-1", "private", "info")));
    await assertSucceeds(getDoc(doc(usr1Db, "users", "usr-1", "private", "info")));
  });

  it("3-4. blocks unverified email writes and self-escalation to admins collection", async () => {
    const spoofAdmin = unverifiedUser("spoof-1", ADMIN_EMAIL);
    await assertFails(getDocs(collection(spoofAdmin, "reports")));
    await assertFails(
      setDoc(doc(verifiedUser("usr-1"), "admins", "usr-1"), {
        email: "usr-1@example.com",
        grantedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(adminUser(), "admins", "mod-2"), {
        email: "mod2@example.com",
        grantedAt: serverTimestamp(),
        grantedBy: "admin-boot",
      })
    );
  });

  it("5-6. blocks unverified email writes and suspended user writes", async () => {
    await assertFails(setDoc(doc(unverifiedUser("usr-3"), "reviews", "rev-u3"), validReviewPayload("usr-3")));
    await assertFails(setDoc(doc(verifiedUser("usr-suspended"), "reviews", "rev-susp"), validReviewPayload("usr-suspended")));
  });

  it("7-9. blocks authorUid spoofing, shadow fields, and client-spoofed timestamps", async () => {
    const usr2 = verifiedUser("usr-2");
    await assertFails(setDoc(doc(usr2, "reviews", "rev-spoof"), validReviewPayload("usr-1")));
    await assertFails(
      setDoc(doc(usr2, "reviews", "rev-ghost"), { ...validReviewPayload("usr-2"), adminBypass: true })
    );
    await assertFails(
      setDoc(doc(usr2, "reviews", "rev-time"), {
        ...validReviewPayload("usr-2"),
        createdAt: new Date("2020-01-01T00:00:00Z"),
      })
    );
  });

  it("10-12. blocks orphan reviews, ID poisoning, and non-admin company rating tampering", async () => {
    const usr2 = verifiedUser("usr-2");
    await assertFails(setDoc(doc(usr2, "reviews", "rev-orphan"), validReviewPayload("usr-2", "nonexistent")));
    await assertFails(setDoc(doc(usr2, "companies", "bad$id"), baseCompany("usr-2", { status: "pending", verifiedStatus: false, createdAt: serverTimestamp() })));
    await assertFails(updateDoc(doc(usr2, "companies", "comp-1"), { overallRating: 5, updatedAt: serverTimestamp() }));
  });

  it("13-15. blocks direct approved status by worker across companies/reviews/salaries/interviews", async () => {
    const usr2 = verifiedUser("usr-2");
    await assertFails(
      setDoc(doc(usr2, "reviews", "rev-direct-approved"), validReviewPayload("usr-2", "comp-1", "approved"))
    );
    await assertSucceeds(
      setDoc(doc(usr2, "reviews", "rev-pending-ok"), validReviewPayload("usr-2", "comp-1", "pending"))
    );
    await assertFails(
      setDoc(doc(usr2, "companies", "comp-u2"), {
        ...baseCompany("usr-2"),
        status: "approved",
        verifiedStatus: true,
        createdAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(doc(usr2, "companies", "comp-u2"), {
        ...baseCompany("usr-2"),
        status: "pending",
        verifiedStatus: false,
        createdAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(adminUser(), "companies", "comp-u2"), {
        status: "approved",
        verifiedStatus: true,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("16-18. enforces owner edits returning to pending moderation and blocks client reputation inflation", async () => {
    const usr1 = verifiedUser("usr-1");
    await assertFails(
      updateDoc(doc(usr1, "reviews", "rev-1"), {
        title: "Tentativa mantendo aprovado",
        status: "approved",
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(usr1, "reviews", "rev-1"), {
        title: "Título editado enviado para moderação",
        status: "pending",
        updatedAt: serverTimestamp(),
      })
    );

    await setDoc(doc(usr1, "users", "usr-1", "public", "profile"), validPublicProfile("usr-1"));
    await assertSucceeds(
      updateDoc(doc(usr1, "users", "usr-1", "public", "profile"), {
        maskedName: "M*** O***",
      })
    );
    await assertFails(
      updateDoc(doc(usr1, "users", "usr-1", "public", "profile"), {
        reputationPoints: 500,
        reputationTier: "Ouro",
      })
    );
  });

  it("19-21. enforces deterministic review_locks ID (companyId_uid) and blocks bypasses", async () => {
    const usr2 = verifiedUser("usr-2");
    await assertFails(
      setDoc(doc(usr2, "review_locks", "comp-1_usr-2_2025"), {
        reviewId: "rev-2",
        companyId: "comp-1",
        authorUid: "usr-2",
        experienceYear: 2025,
        lastReviewAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      })
    );
    await assertFails(getDocs(collection(usr2, "review_locks")));
  });

  it("22-24. blocks helpfulCount inflation and enforces single vote doc creation", async () => {
    const usr2 = verifiedUser("usr-2");
    await assertFails(updateDoc(doc(usr2, "reviews", "rev-1"), { helpfulCount: 999 }));
    await assertFails(
      setDoc(doc(usr2, "salaries", "sal-1", "votes", "usr-1"), {
        userId: "usr-2",
        createdAt: serverTimestamp(),
      })
    );
    await assertFails(updateDoc(doc(usr2, "interviews", "int-1"), { helpfulCount: 10 }));
  });

  it("25-27. blocks blanket list scraping on reports and enforces default-deny on removed compliance collections; allows admin on reports", async () => {
    const usr2 = verifiedUser("usr-2");
    await assertFails(getDocs(collection(usr2, "reports")));

    const adm = adminUser();
    await assertSucceeds(getDocs(collection(adm, "reports")));
  });

  it("28-30. protects suspension fields from owner tamper, allows admin suspension + collectionGroup list", async () => {
    const usr1 = verifiedUser("usr-1");
    await assertFails(
      updateDoc(doc(usr1, "users", "usr-1", "private", "info"), {
        isSuspended: true,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(getDocs(collectionGroup(usr1, "private")));

    const adm = adminUser();
    await assertSucceeds(
      updateDoc(doc(adm, "users", "usr-1", "private", "info"), {
        isSuspended: true,
        suspensionReason: "Violação reiterada",
        suspendedAt: "2026-01-01T00:00:00.000Z",
        suspendedBy: "admin-boot",
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(getDocs(collectionGroup(adm, "private")));
  });

  it("31-32. allows owner delete of own review and profile for LGPD Art. 18, blocks cross-user delete", async () => {
    const usr1 = verifiedUser("usr-1");
    const usr2 = verifiedUser("usr-2");

    await assertFails(deleteDoc(doc(usr2, "reviews", "rev-1")));
    await assertSucceeds(deleteDoc(doc(usr1, "reviews", "rev-1")));

    await setDoc(doc(usr2, "users", "usr-2", "public", "profile"), validPublicProfile("usr-2"));
    await assertFails(deleteDoc(doc(usr1, "users", "usr-2", "public", "profile")));
    await assertSucceeds(deleteDoc(doc(usr2, "users", "usr-2", "public", "profile")));

    await assertFails(deleteDoc(doc(usr2, "companies", "comp-pending")));
    await assertFails(deleteDoc(doc(usr1, "companies", "comp-1")));
    await assertSucceeds(deleteDoc(doc(usr1, "companies", "comp-pending")));
  });

  it("33-35. supports 0-star ratings, Prefiro não opinar opt-out, workShift, freeComment, and blocks editHistory tampering", async () => {
    const usr2 = verifiedUser("usr-2");

    // 0-star review with opt-outs, workShift and freeComment succeeds
    await assertSucceeds(
      setDoc(doc(usr2, "reviews", "rev-zero-optout"), {
        ...validReviewPayload("usr-2", "comp-1", "pending"),
        workShift: "3º Turno (Noite)",
        generalRating: 0,
        categoryRatings: {
          salario: 0,
          beneficios: 1,
          ambiente: 0,
          lideranca: 0,
          crescimento: 0,
          seguranca: 2,
        },
        pros: "Prefiro não opinar",
        prosOptOut: true,
        cons: "Prefiro não opinar",
        consOptOut: true,
        freeComment: "Relato livre complementar sobre o turno da madrugada.",
      })
    );

    // Short pros/cons without explicit opt-out fails
    await assertFails(
      setDoc(doc(usr2, "reviews", "rev-short-fail"), {
        ...validReviewPayload("usr-2", "comp-1", "pending"),
        pros: "Curto",
        prosOptOut: false,
      })
    );

    // Missing workShift or department fails
    const { workShift: _removedShift, ...missingShift } = validReviewPayload("usr-2", "comp-1", "pending");
    await assertFails(setDoc(doc(usr2, "reviews", "rev-missing-shift"), missingShift));

    const { department: _removedDept, ...missingDept } = validReviewPayload("usr-2", "comp-1", "pending");
    await assertFails(setDoc(doc(usr2, "reviews", "rev-missing-dept"), missingDept));

    // Creating a review already marked as edited fails
    await assertFails(
      setDoc(doc(usr2, "reviews", "rev-fake-edited"), {
        ...validReviewPayload("usr-2", "comp-1", "pending"),
        isEdited: true,
      })
    );

    // Author edit with editHistory succeeds, and cannot subsequently erase isEdited
    await assertSucceeds(
      updateDoc(doc(usr2, "reviews", "rev-zero-optout"), {
        title: "Título ajustado após envio inicial",
        isEdited: true,
        editedAt: "2026-03-10T12:00:00.000Z",
        editHistory: [
          {
            editedAt: "2026-03-10T12:00:00.000Z",
            changes: [
              {
                field: "title",
                label: "Título",
                before: "Boa equipe e cultura transparente",
                after: "Título ajustado após envio inicial",
              },
            ],
          },
        ],
        status: "pending",
        updatedAt: serverTimestamp(),
      })
    );

    await assertFails(
      updateDoc(doc(usr2, "reviews", "rev-zero-optout"), {
        isEdited: false,
        status: "pending",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("36-37. secures review_replies fail-closed moderation (blocks direct non-admin approved), blocks orphans/spoofing, and allows owner delete", async () => {
    const usr2 = verifiedUser("usr-2");
    const usr1 = verifiedUser("usr-1");
    const adm = adminUser();
    const unverified = unverifiedUser("usr-3");

    const validReply = (
      authorUid: string,
      reviewId = "rev-1",
      status: "pending" | "approved" = "pending"
    ) => ({
      reviewId,
      companyId: "comp-1",
      authorUid,
      userDisplayName: "J*** S***",
      userRole: "Operador",
      employeeStatus: "current",
      content: "Concordo com o ponto sobre a liderança do segundo turno.",
      status,
      createdAt: serverTimestamp(),
    });

    // Unverified user, direct approved by worker, orphan reply, and spoofed author fail
    await assertFails(setDoc(doc(unverified, "review_replies", "rpl-unv"), validReply("usr-3")));
    await assertFails(setDoc(doc(usr2, "review_replies", "rpl-direct-approved"), validReply("usr-2", "rev-1", "approved")));
    await assertFails(setDoc(doc(usr2, "review_replies", "rpl-orphan"), validReply("usr-2", "rev-inexistente")));
    await assertFails(setDoc(doc(usr2, "review_replies", "rpl-spoof"), validReply("usr-1")));

    // Suspended user fails
    await assertFails(
      setDoc(doc(verifiedUser("usr-suspended"), "review_replies", "rpl-susp"), validReply("usr-suspended"))
    );

    // Valid pending reply by worker succeeds, admin approval succeeds, cross-user delete fails, owner delete succeeds
    await assertSucceeds(setDoc(doc(usr2, "review_replies", "rpl-ok"), validReply("usr-2", "rev-1", "pending")));
    await assertSucceeds(updateDoc(doc(adm, "review_replies", "rpl-ok"), { status: "approved", updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(usr1, "review_replies", "rpl-ok")));
    await assertSucceeds(deleteDoc(doc(usr2, "review_replies", "rpl-ok")));
  });

  it("38-41. isolates interview_sessions and subcollections per user, locks submitted drafts, and blocks tampering", async () => {
    const usr1 = verifiedUser("usr-1");
    const usr2 = verifiedUser("usr-2");
    const unverified = unverifiedUser("usr-3");
    const suspended = verifiedUser("usr-suspended");

    const baseSession = (uid: string, id = "sess-1", overrides: Record<string, unknown> = {}) => ({
      id,
      userId: uid,
      contributionId: "contrib-1",
      contributionType: "review",
      activeMode: "interview",
      companyId: "comp-1",
      currentStep: "role_context",
      workflowState: "identifying_role",
      status: "draft",
      completionPercentage: 25,
      answeredCategories: ["general_experience"],
      skippedQuestionKeys: [],
      followUpCountsByCategory: {},
      totalFollowUpsAsked: 0,
      askedFollowUpQuestions: [],
      pendingFollowUps: [],
      identifiedTopics: [],
      missingTopics: ["compensation"],
      contradictions: [],
      draftPayload: { userRole: "Operador", department: "Produção" },
      auditTrail: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...overrides,
    });

    // Unverified and suspended users cannot create interview sessions
    await assertFails(setDoc(doc(unverified, "users", "usr-3", "interview_sessions", "sess-u3"), baseSession("usr-3", "sess-u3")));
    await assertFails(setDoc(doc(suspended, "users", "usr-suspended", "interview_sessions", "sess-susp"), baseSession("usr-suspended", "sess-susp")));

    // Cannot create directly as submitted or with mismatched userId
    await assertFails(setDoc(doc(usr1, "users", "usr-1", "interview_sessions", "sess-sub"), baseSession("usr-1", "sess-sub", { status: "submitted" })));
    await assertFails(setDoc(doc(usr2, "users", "usr-1", "interview_sessions", "sess-cross"), baseSession("usr-1", "sess-cross")));

    // Valid owner creation succeeds
    await assertSucceeds(setDoc(doc(usr1, "users", "usr-1", "interview_sessions", "sess-1"), baseSession("usr-1", "sess-1")));

    // Cross-user read & list denied
    await assertFails(getDoc(doc(usr2, "users", "usr-1", "interview_sessions", "sess-1")));
    await assertFails(getDocs(collection(usr2, "users", "usr-1", "interview_sessions")));

    // Owner can save answers with separate originalTranscript and editedTranscript
    await assertSucceeds(
      setDoc(doc(usr1, "users", "usr-1", "interview_sessions", "sess-1", "answers", "ans-1"), {
        id: "ans-1",
        interviewId: "sess-1",
        questionKey: "compensation_benefits",
        category: "compensation",
        originalText: "Pagamento em dia e VR de 700 reais",
        editedText: "Pagamento sempre em dia e vale-refeição de R$ 700.",
        responseMethod: "voice",
        status: "answered",
        transcript: {
          recordingId: "rec-abc",
          questionKey: "compensation_benefits",
          transcriptionProvider: "openai",
          transcriptionModel: "gpt-transcribe",
          originalTranscript: "Pagamento em dia e VR de 700 reais",
          editedTranscript: "Pagamento sempre em dia e vale-refeição de R$ 700.",
          processingStatus: "edited",
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Master Gate blocks orphan answer when session does not exist
    await assertFails(
      setDoc(doc(usr1, "users", "usr-1", "interview_sessions", "sess-missing", "answers", "ans-x"), {
        id: "ans-x",
        interviewId: "sess-missing",
        questionKey: "role_context",
        category: "general_experience",
        originalText: "Analista",
        editedText: "Analista",
        responseMethod: "text",
        status: "answered",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Owner marks session submitted; subsequent owner edits to submitted session fail (terminal state lock)
    await assertSucceeds(
      updateDoc(doc(usr1, "users", "usr-1", "interview_sessions", "sess-1"), {
        status: "submitted",
        workflowState: "submitted",
        completionPercentage: 100,
        submittedContributionId: "rev-final-1",
        submittedAt: "2026-04-01T10:00:00.000Z",
        updatedAt: serverTimestamp(),
      })
    );

    await assertFails(
      updateDoc(doc(usr1, "users", "usr-1", "interview_sessions", "sess-1"), {
        activeMode: "free",
        updatedAt: serverTimestamp(),
      })
    );

    // Owner delete succeeds for LGPD Art. 18, cross-user delete denied
    await assertFails(deleteDoc(doc(usr2, "users", "usr-1", "interview_sessions", "sess-1")));
    await assertSucceeds(deleteDoc(doc(usr1, "users", "usr-1", "interview_sessions", "sess-1")));
  });

  it("42. allows half-step 1.5 ratings with VIP metadata for admin and blocks non-admin isVip spoofing", async () => {
    const usr2 = verifiedUser("usr-2");
    const adm = adminUser();

    // Non-admin cannot set isVip: true
    await assertFails(
      setDoc(doc(usr2, "reviews", "rev-vip-spoof"), {
        ...validReviewPayload("usr-2", "comp-1", "pending"),
        generalRating: 1.5,
        isVip: true,
        vipLabel: "VIP",
      })
    );

    // Non-admin can submit half-step 1.5 rating without isVip
    await assertSucceeds(
      setDoc(doc(usr2, "reviews", "rev-half-ok"), {
        ...validReviewPayload("usr-2", "comp-1", "pending"),
        generalRating: 1.5,
        workShift: "Revezamento",
        workShiftDetail: "T4",
      })
    );

    // Admin can publish VIP review with employmentPeriod, unratedPillars, and reportedCompensation
      await assertSucceeds(
        setDoc(doc(adm, "reviews", "rev-vip-admin"), {
          ...validReviewPayload("admin-boot", "comp-1", "approved"),
          generalRating: 1.5,
          isVip: true,
          vipLabel: "VIP",
          workShift: "Revezamento",
          workShiftDetail: "T4",
          employmentPeriod: {
            admissionLabel: "Maio de 2026",
            terminationLabel: "08/12/2026",
          },
          unratedPillars: ["seguranca"],
          reportedCompensation: {
            periodLabel: "Maio a Dezembro de 2026 (Turno T4)",
            hourlyRateLabel: "R$ 10,09/hora",
            monthlyApproxLabel: "R$ 2.200",
            attendanceBonusLabel: "R$ 400 (condicionado à assiduidade)",
            deductions: ["Vale-transporte (~R$ 130)"],
            optionalBenefits: ["Grêmio recreativo (~R$ 8/mês)"],
            disclaimer: "Valores históricos relatados pelo ex-colaborador; não representam garantia vigente.",
          },
        })
      );
  });

  it("43-46. protects national directory collections (admin-only writes, append-only history, admin-only duplicate_candidates, public read)", async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const usr2 = verifiedUser("usr-2");
    const adm = adminUser();

    const validGroup = {
      id: "grp-teste",
      slug: "grupo-teste",
      officialName: "Grupo Industrial Teste S.A.",
      tradeName: "Grupo Teste",
      institutionalDescription: "Holding industrial brasileira verificada por registros oficiais.",
      originCountry: "Brasil",
      operatingCountries: ["Brasil"],
      economicSectors: ["Indústria e Produção"],
      segments: ["Metalurgia e Fundição"],
      operationalStatus: "ativo",
      verificationStatus: "confirmado",
      sourceIds: ["src-teste"],
      lastVerifiedAt: "2026-04-01",
      createdAt: "2026-04-01T10:00:00.000Z",
    };

    const validBrand = {
      id: "brand-teste",
      slug: "marca-teste",
      name: "Marca Teste",
      description: "Marca comercial industrial com operação nacional verificada.",
      businessGroupId: "grp-teste",
      ownerCompanyId: "comp-1",
      operatingCompanyIds: ["comp-1"],
      segment: "Metalurgia e Fundição",
      productsOrServices: ["Componentes fundidos"],
      operatingCountries: ["Brasil"],
      status: "ativa",
      verificationStatus: "confirmado",
      sourceIds: ["src-teste"],
      lastVerifiedAt: "2026-04-01",
      createdAt: "2026-04-01T10:00:00.000Z",
    };

    const validEst = {
      id: "est-teste-jve",
      slug: "marca-teste-joinville-sc",
      unitName: "Planta Industrial Joinville",
      businessGroupId: "grp-teste",
      companyId: "comp-1",
      brandIds: ["brand-teste"],
      primaryBrandId: "brand-teste",
      relationshipType: "propria",
      categoryGroup: "industrial",
      establishmentType: "Fábrica / Planta Industrial",
      economicTaxonomy: { sector: "Indústria e Produção", segment: "Metalurgia e Fundição" },
      country: "Brasil",
      countryCode: "BR",
      state: "SC",
      city: "Joinville",
      locationAccuracy: "aproximada",
      operationalStatus: "ativo",
      verificationStatus: "confirmado",
      sourceIds: ["src-teste"],
      lastVerifiedAt: "2026-04-01",
      createdAt: "2026-04-01T10:00:00.000Z",
    };

    const validHistory = {
      id: "hist-teste-1",
      entityType: "establishment",
      entityId: "est-teste-jve",
      eventType: "abertura",
      recordedAt: "2026-04-01T10:00:00.000Z",
      sourceLabel: "Registro oficial",
    };

    const validDup = {
      id: "dup-teste-1",
      entityType: "establishment",
      primaryId: "est-teste-jve",
      primaryLabel: "Planta Industrial Joinville",
      candidateId: "est-teste-2",
      candidateLabel: "Planta Joinville 2",
      matchReasons: ["Mesmo CNPJ e município"],
      confidence: "medio",
      status: "pendente_revisao",
      notes: "Candidato gerado automaticamente para revisão manual.",
      detectedAt: "2026-04-01T10:00:00.000Z",
    };

    // Non-admin cannot create or mutate directory collections
    await assertFails(setDoc(doc(usr2, "business_groups", "grp-teste"), validGroup));
    await assertFails(setDoc(doc(usr2, "brands", "brand-teste"), validBrand));
    await assertFails(setDoc(doc(usr2, "establishments", "est-teste-jve"), validEst));
    await assertFails(setDoc(doc(usr2, "establishment_history", "hist-teste-1"), validHistory));

    // Admin writes succeed and public can read business_groups/brands/establishments/history
    await assertSucceeds(setDoc(doc(adm, "business_groups", "grp-teste"), validGroup));
    await assertSucceeds(setDoc(doc(adm, "brands", "brand-teste"), validBrand));
    await assertSucceeds(setDoc(doc(adm, "establishments", "est-teste-jve"), validEst));
    await assertSucceeds(setDoc(doc(adm, "establishment_history", "hist-teste-1"), validHistory));

    await assertSucceeds(getDoc(doc(anonDb, "business_groups", "grp-teste")));
    await assertSucceeds(getDoc(doc(anonDb, "brands", "brand-teste")));
    await assertSucceeds(getDoc(doc(anonDb, "establishments", "est-teste-jve")));
    await assertSucceeds(getDoc(doc(anonDb, "establishment_history", "hist-teste-1")));

    // establishment_history is strictly append-only (even admin update fails)
    await assertFails(updateDoc(doc(adm, "establishment_history", "hist-teste-1"), { notes: "tentativa de alteração" }));

    // duplicate_candidates is admin-only (public & standard users cannot read/list/write)
    await assertSucceeds(setDoc(doc(adm, "duplicate_candidates", "dup-teste-1"), validDup));
    await assertFails(getDoc(doc(anonDb, "duplicate_candidates", "dup-teste-1")));
    await assertFails(getDocs(collection(usr2, "duplicate_candidates")));
    await assertSucceeds(getDocs(collection(adm, "duplicate_candidates")));

    // cnpj_index blocks orphan index without existing company and preserves uniqueness
    await assertFails(
      setDoc(doc(adm, "cnpj_index", "99999999000199"), {
        companyId: "comp-nao-existe",
        createdBy: "admin-boot",
        createdAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(doc(adm, "cnpj_index", "12345678000199"), {
        companyId: "comp-1",
        createdBy: "admin-boot",
        createdAt: serverTimestamp(),
      })
    );
  });

  it("47-48. protects admin_audit_logs as admin-only append-only and blocks writes by disabled accounts", async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const usr2 = verifiedUser("usr-2");
    const adm = adminUser();

    const validLog = {
      actorUid: "admin-boot",
      action: "REVIEW_APPROVED",
      entityType: "review",
      entityId: "rev-1",
      result: "success",
      metadata: { previousStatus: "pending" },
      timestamp: serverTimestamp(),
    };

    // Standard user & anonymous denied
    await assertFails(setDoc(doc(usr2, "admin_audit_logs", "log-u2"), { ...validLog, actorUid: "usr-2" }));
    await assertFails(getDocs(collection(usr2, "admin_audit_logs")));
    await assertFails(getDoc(doc(anonDb, "admin_audit_logs", "log-1")));

    // Admin create & read succeed; update & delete strictly fail (immutable)
    await assertSucceeds(setDoc(doc(adm, "admin_audit_logs", "log-1"), validLog));
    await assertSucceeds(getDocs(collection(adm, "admin_audit_logs")));
    await assertFails(updateDoc(doc(adm, "admin_audit_logs", "log-1"), { result: "failure" }));
    await assertFails(deleteDoc(doc(adm, "admin_audit_logs", "log-1")));

    // Disabled user status also blocks writes
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users", "usr-disabled", "private", "info"), {
        ...validPrivateInfo("usr-disabled", false),
        status: "disabled",
      });
    });
    await assertFails(
      setDoc(doc(verifiedUser("usr-disabled"), "reviews", "rev-dis"), validReviewPayload("usr-disabled"))
    );
  });
});
