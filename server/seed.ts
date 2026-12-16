import { FieldValue, WriteBatch } from "firebase-admin/firestore";
import { getAdminFirestore, isAdminSdkIamError } from "./firebaseAdmin";
import {
  INITIAL_COMPANIES,
  INITIAL_REVIEWS,
  INITIAL_REVIEW_REPLIES,
  INITIAL_SALARIES,
  INITIAL_INTERVIEWS,
} from "../src/data/initialData";
import { slugifyCompanyName } from "../src/lib/companyMetrics";

export interface SeedExecutionResult {
  seeded: boolean;
  addedCount: number;
  skippedCount: number;
  requiresExternalIam?: boolean;
  error?: string;
}

const MAX_BATCH_OPS = 350;

/**
 * Seed idempotente do catálogo inicial via Firebase Admin SDK.
 * Nunca sobrescreve empresas, relatos, respostas, salários ou entrevistas já existentes.
 */
export async function seedCatalogViaAdminDb(
  operatorUid: string
): Promise<SeedExecutionResult> {
  const db = getAdminFirestore();
  if (!db) {
    return {
      seeded: false,
      addedCount: 0,
      skippedCount: 0,
      requiresExternalIam: true,
      error: "Firebase Admin Firestore não disponível neste ambiente.",
    };
  }

  try {
    let addedCount = 0;
    let skippedCount = 0;

    const commitOps = async (
      builders: Array<(batch: WriteBatch) => number>
    ): Promise<void> => {
      let batch = db.batch();
      let ops = 0;
      for (const build of builders) {
        if (ops >= MAX_BATCH_OPS) {
          await batch.commit();
          batch = db.batch();
          ops = 0;
        }
        ops += build(batch);
      }
      if (ops > 0) {
        await batch.commit();
      }
    };

    // 1) Companies & CNPJ Index
    const existingCompaniesSnap = await db.collection("companies").select("isSeedCatalog").get();
    const existingCompanyMap = new Map(
      existingCompaniesSnap.docs.map((d) => [d.id, d.data()])
    );
    const companyOps: Array<(batch: WriteBatch) => number> = [];

    for (const c of INITIAL_COMPANIES) {
      const existingMeta = existingCompanyMap.get(c.id);
      if (existingCompanyMap.has(c.id)) {
        if (existingMeta?.isSeedCatalog === true) {
          companyOps.push((batch) => {
            const ref = db.collection("companies").doc(c.id);
            batch.update(ref, {
              name: c.name.slice(0, 140),
              slug: slugifyCompanyName(c.name),
              ...(c.cnpj ? { cnpj: c.cnpj.slice(0, 18) } : {}),
              ...(c.websiteUrl ? { websiteUrl: c.websiteUrl.slice(0, 300) } : {}),
              ...(c.logoUrl ? { logoUrl: c.logoUrl.slice(0, 400) } : {}),
              ...(c.badgeBgColor ? { badgeBgColor: c.badgeBgColor.slice(0, 80) } : {}),
              ...(c.cityIbgeId ? { cityIbgeId: String(c.cityIbgeId).slice(0, 20) } : {}),
              segment: c.segment,
              description: c.description.slice(0, 1000),
              pros: c.pros.slice(0, 10).map((item) => item.slice(0, 300)),
              cons: c.cons.slice(0, 10).map((item) => item.slice(0, 300)),
              consolidatedSummary: c.consolidatedSummary.slice(0, 1500),
              featured: Boolean(c.featured),
              mostSearched: Boolean(c.mostSearched),
              updatedAt: FieldValue.serverTimestamp(),
            });
            return 1;
          });
          addedCount++;
        } else {
          skippedCount++;
        }
        continue;
      }
      companyOps.push((batch) => {
        let count = 1;
        const ref = db.collection("companies").doc(c.id);
        batch.set(ref, {
          name: c.name.slice(0, 140),
          slug: slugifyCompanyName(c.name),
          ...(c.cnpj ? { cnpj: c.cnpj.slice(0, 18) } : {}),
          ...(c.websiteUrl ? { websiteUrl: c.websiteUrl.slice(0, 300) } : {}),
          status: "approved",
          ...(c.logoUrl ? { logoUrl: c.logoUrl.slice(0, 400) } : {}),
          ...(c.badgeBgColor ? { badgeBgColor: c.badgeBgColor.slice(0, 80) } : {}),
          state: c.state,
          cityName: c.cityName.slice(0, 120),
          ...(c.cityIbgeId ? { cityIbgeId: String(c.cityIbgeId).slice(0, 20) } : {}),
          segment: c.segment,
          description: c.description.slice(0, 1000),
          verifiedStatus: Boolean(c.verifiedStatus),
          overallRating: c.overallRating,
          ratingsCount: c.ratingsCount,
          recommendationPercentage: c.recommendationPercentage,
          categoryRatings: c.categoryRatings,
          ratingHistory: c.ratingHistory,
          pros: c.pros.slice(0, 10).map((item) => item.slice(0, 300)),
          cons: c.cons.slice(0, 10).map((item) => item.slice(0, 300)),
          consolidatedSummary: c.consolidatedSummary.slice(0, 1500),
          featured: Boolean(c.featured),
          mostSearched: Boolean(c.mostSearched),
          isSeedCatalog: true,
          createdBy: operatorUid,
          createdAt: FieldValue.serverTimestamp(),
        });

        const cleanCnpj = (c.cnpj || "").replace(/\D/g, "");
        if (cleanCnpj.length === 14) {
          const cnpjRef = db.collection("cnpj_index").doc(cleanCnpj);
          batch.set(cnpjRef, {
            companyId: c.id,
            createdBy: operatorUid,
            createdAt: FieldValue.serverTimestamp(),
          });
          count++;
        }
        return count;
      });
      addedCount++;
    }
    await commitOps(companyOps);

    // 2) Reviews, Salaries & Interviews
    const [existingReviewsSnap, existingSalariesSnap, existingInterviewsSnap] =
      await Promise.all([
        db.collection("reviews").select().get(),
        db.collection("salaries").select().get(),
        db.collection("interviews").select().get(),
      ]);

    const existingReviewIds = new Set(existingReviewsSnap.docs.map((d) => d.id));
    const existingSalaryIds = new Set(existingSalariesSnap.docs.map((d) => d.id));
    const existingInterviewIds = new Set(existingInterviewsSnap.docs.map((d) => d.id));

    const contentOps: Array<(batch: WriteBatch) => number> = [];

    for (const r of INITIAL_REVIEWS) {
      if (existingReviewIds.has(r.id)) {
        skippedCount++;
        continue;
      }
      contentOps.push((batch) => {
        const ref = db.collection("reviews").doc(r.id);
        batch.set(ref, {
          companyId: r.companyId,
          companyName: r.companyName.slice(0, 140),
          authorUid: operatorUid,
          userDisplayName: r.userDisplayName.slice(0, 60),
          userRole: r.userRole.slice(0, 120),
          department: (r.department || "Geral").slice(0, 100),
          employeeStatus: r.employeeStatus,
          contractType: r.contractType,
          workSchedule: r.workSchedule || "5x2",
          workShift: r.workShift || "Diurno / Comercial",
          workYears: r.workYears,
          experienceYear: r.experienceYear,
          generalRating: r.generalRating,
          categoryRatings: r.categoryRatings,
          title: r.title.slice(0, 180),
          pros: r.pros.slice(0, 2500),
          cons: r.cons.slice(0, 2500),
          ...(r.prosOptOut ? { prosOptOut: true } : {}),
          ...(r.consOptOut ? { consOptOut: true } : {}),
          ...(r.freeComment ? { freeComment: r.freeComment.slice(0, 2500) } : {}),
          ...(r.isVip ? { isVip: true } : {}),
          ...(r.vipLabel ? { vipLabel: r.vipLabel.slice(0, 40) } : {}),
          ...(r.workShiftDetail ? { workShiftDetail: r.workShiftDetail.slice(0, 40) } : {}),
          ...(r.employmentPeriod ? { employmentPeriod: r.employmentPeriod } : {}),
          ...(r.unratedPillars ? { unratedPillars: r.unratedPillars } : {}),
          ...(r.reportedCompensation ? { reportedCompensation: r.reportedCompensation } : {}),
          helpfulCount: r.helpfulCount,
          unhelpfulCount: r.unhelpfulCount,
          reportsCount: 0,
          status: "approved",
          isSeedCatalog: true,
          createdAt: FieldValue.serverTimestamp(),
        });
        return 1;
      });
      addedCount++;
    }

    for (const s of INITIAL_SALARIES) {
      if (existingSalaryIds.has(s.id)) {
        skippedCount++;
        continue;
      }
      contentOps.push((batch) => {
        const ref = db.collection("salaries").doc(s.id);
        batch.set(ref, {
          companyId: s.companyId,
          companyName: s.companyName.slice(0, 140),
          authorUid: operatorUid,
          role: s.role.slice(0, 120),
          seniority: s.seniority,
          contractType: s.contractType,
          workSchedule: s.workSchedule,
          monthlySalary: s.monthlySalary,
          ...(s.yearlyBonus !== undefined ? { yearlyBonus: s.yearlyBonus } : {}),
          benefits: s.benefits.slice(0, 15),
          workModel: s.workModel,
          city: s.city.slice(0, 120),
          state: s.state,
          userDisplayName: s.userDisplayName.slice(0, 60),
          helpfulCount: s.helpfulCount,
          status: "approved",
          isSeedCatalog: true,
          createdAt: FieldValue.serverTimestamp(),
        });
        return 1;
      });
      addedCount++;
    }

    for (const i of INITIAL_INTERVIEWS) {
      if (existingInterviewIds.has(i.id)) {
        skippedCount++;
        continue;
      }
      contentOps.push((batch) => {
        const ref = db.collection("interviews").doc(i.id);
        batch.set(ref, {
          companyId: i.companyId,
          companyName: i.companyName.slice(0, 140),
          authorUid: operatorUid,
          role: i.role.slice(0, 120),
          experience: i.experience,
          difficulty: i.difficulty,
          gotOffer: i.gotOffer,
          durationWeeks: i.durationWeeks,
          stages: i.stages.slice(0, 15),
          questionsAsked: i.questionsAsked.slice(0, 15),
          advice: i.advice.slice(0, 2000),
          userDisplayName: i.userDisplayName.slice(0, 60),
          helpfulCount: i.helpfulCount,
          status: "approved",
          isSeedCatalog: true,
          createdAt: FieldValue.serverTimestamp(),
        });
        return 1;
      });
      addedCount++;
    }

    await commitOps(contentOps);

    // 3) Review Replies (after reviews are committed; strict schema without isSeedCatalog)
    const existingRepliesSnap = await db.collection("review_replies").select().get();
    const existingReplyIds = new Set(existingRepliesSnap.docs.map((d) => d.id));
    const replyOps: Array<(batch: WriteBatch) => number> = [];

    for (const rpl of INITIAL_REVIEW_REPLIES) {
      if (existingReplyIds.has(rpl.id)) {
        skippedCount++;
        continue;
      }
      replyOps.push((batch) => {
        const ref = db.collection("review_replies").doc(rpl.id);
        batch.set(ref, {
          reviewId: rpl.reviewId,
          companyId: rpl.companyId,
          authorUid: operatorUid,
          userDisplayName: rpl.userDisplayName.slice(0, 60),
          ...(rpl.userRole ? { userRole: rpl.userRole.slice(0, 120) } : {}),
          ...(rpl.employeeStatus ? { employeeStatus: rpl.employeeStatus } : {}),
          content: rpl.content.slice(0, 1200),
          status: "approved",
          createdAt: FieldValue.serverTimestamp(),
        });
        return 1;
      });
      addedCount++;
    }

    await commitOps(replyOps);

    return {
      seeded: addedCount > 0,
      addedCount,
      skippedCount,
    };
  } catch (err) {
    return {
      seeded: false,
      addedCount: 0,
      skippedCount: 0,
      requiresExternalIam: isAdminSdkIamError(err),
      error: "Não foi possível gravar o seed inicial no Firestore pelo servidor.",
    };
  }
}
