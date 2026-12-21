import prisma from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import {
  DEFAULT_TNPDCL_LT_IA_2026_CONFIG,
  TariffEligibilityBranch,
  TariffSlabConfig,
  TariffVersionConfig,
  validateTariffConfig,
} from './tariff.engine';

export interface CreateTariffVersionInput {
  code?: string;
  name: string;
  state?: string;
  discom?: string;
  consumerCategory?: string;
  billingFrequency?: string;
  effectiveFrom: string | Date;
  effectiveTo?: string | Date | null;
  fixedChargePaise?: number;
  taxRateBps?: number;
  lowBranchMaxUnits?: number;
  lowBranchFreeUnits?: number;
  highBranchFreeUnits?: number;
  regulatoryOrderRef?: string | null;
  notes?: string | null;
  verificationStatus?: 'PENDING_REGULATORY_VERIFICATION' | 'VERIFIED' | 'SUPERSEDED';
  slabs: TariffSlabConfig[];
}

export interface ApproveTariffVersionInput {
  approvedBy: string;
  regulatoryOrderRef?: string;
  verificationStatus?: 'PENDING_REGULATORY_VERIFICATION' | 'VERIFIED';
  notes?: string;
}

function mapRecordToConfig(record: any): TariffVersionConfig {
  return {
    id: record.id,
    code: record.code,
    name: record.name,
    state: record.state,
    discom: record.discom,
    consumerCategory: record.consumerCategory,
    billingFrequency: record.billingFrequency,
    currency: 'INR',
    versionNumber: record.versionNumber,
    status: record.status,
    verificationStatus: record.verificationStatus,
    regulatoryOrderRef: record.regulatoryOrderRef,
    notes: record.notes,
    effectiveFrom: record.effectiveFrom,
    effectiveTo: record.effectiveTo,
    fixedChargePaise: record.fixedChargePaise,
    taxRateBps: record.taxRateBps,
    lowBranchMaxUnits: record.lowBranchMaxUnits,
    lowBranchFreeUnits: record.lowBranchFreeUnits,
    highBranchFreeUnits: record.highBranchFreeUnits,
    slabs: (record.slabs || []).map((s: any) => ({
      branch: s.branch as TariffEligibilityBranch,
      fromUnit: s.fromUnit,
      toUnit: s.toUnit,
      ratePaise: s.ratePaise,
      isFreeSlab: Boolean(s.isFreeSlab),
      sortOrder: s.sortOrder,
    })),
  };
}

export class TariffVersionService {
  /**
   * Ensures an initial configurable TNPDCL LT-IA 2026 schedule exists in DB (when DB is online),
   * never overwriting already stored versions.
   */
  public async ensureInitialScheduleSeeded(actorId = 'system-seed'): Promise<TariffVersionConfig> {
    try {
      const existingCount = await prisma.tariffVersion.count();
      if (existingCount > 0) {
        const activeApproved = await prisma.tariffVersion.findFirst({
          where: {
            consumerCategory: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.consumerCategory,
            status: 'APPROVED',
          },
          orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
          include: { slabs: { orderBy: [{ branch: 'asc' }, { sortOrder: 'asc' }] } },
        });
        if (activeApproved) return mapRecordToConfig(activeApproved);

        const latestAny = await prisma.tariffVersion.findFirst({
          where: { consumerCategory: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.consumerCategory },
          orderBy: [{ versionNumber: 'desc' }],
          include: { slabs: { orderBy: [{ branch: 'asc' }, { sortOrder: 'asc' }] } },
        });
        if (latestAny) return mapRecordToConfig(latestAny);
      }

      const created = await prisma.tariffVersion.create({
        data: {
          code: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.code,
          name: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.name,
          state: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.state,
          discom: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.discom,
          consumerCategory: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.consumerCategory,
          billingFrequency: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.billingFrequency,
          currency: 'INR',
          versionNumber: 1,
          status: 'APPROVED',
          verificationStatus: 'PENDING_REGULATORY_VERIFICATION',
          regulatoryOrderRef: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.regulatoryOrderRef,
          notes: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.notes,
          effectiveFrom: new Date(DEFAULT_TNPDCL_LT_IA_2026_CONFIG.effectiveFrom),
          fixedChargePaise: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.fixedChargePaise,
          taxRateBps: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.taxRateBps,
          lowBranchMaxUnits: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.lowBranchMaxUnits,
          lowBranchFreeUnits: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.lowBranchFreeUnits,
          highBranchFreeUnits: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.highBranchFreeUnits,
          createdBy: actorId,
          approvedBy: actorId,
          approvedAt: new Date(),
          slabs: {
            create: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.slabs.map((s) => ({
              branch: s.branch,
              fromUnit: s.fromUnit,
              toUnit: s.toUnit,
              ratePaise: s.ratePaise,
              isFreeSlab: s.isFreeSlab,
              sortOrder: s.sortOrder,
            })),
          },
          auditLogs: {
            create: {
              action: 'CREATED',
              actorId,
              summary:
                'Seeded initial 2026 TNPDCL LT-IA Domestic tariff schedule & subsidy configuration (awaiting official TNERC tariff/subsidy order verification).',
              regulatoryRef: DEFAULT_TNPDCL_LT_IA_2026_CONFIG.regulatoryOrderRef,
              snapshotJson: DEFAULT_TNPDCL_LT_IA_2026_CONFIG as any,
            },
          },
        },
        include: { slabs: { orderBy: [{ branch: 'asc' }, { sortOrder: 'asc' }] } },
      });

      return mapRecordToConfig(created);
    } catch {
      return DEFAULT_TNPDCL_LT_IA_2026_CONFIG;
    }
  }

  public async getActiveTariffConfig(
    consumerCategory = 'LT-IA Domestic',
    referenceDate: Date = new Date()
  ): Promise<TariffVersionConfig> {
    try {
      const record = await prisma.tariffVersion.findFirst({
        where: {
          consumerCategory,
          status: 'APPROVED',
          effectiveFrom: { lte: referenceDate },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: referenceDate } }],
        },
        orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
        include: { slabs: { orderBy: [{ branch: 'asc' }, { sortOrder: 'asc' }] } },
      });

      if (record) return mapRecordToConfig(record);

      // Seed initial schedule once if DB has none
      const count = await prisma.tariffVersion.count();
      if (count === 0) {
        return await this.ensureInitialScheduleSeeded();
      }
      return DEFAULT_TNPDCL_LT_IA_2026_CONFIG;
    } catch {
      return DEFAULT_TNPDCL_LT_IA_2026_CONFIG;
    }
  }

  public async getTariffVersionById(id: string): Promise<TariffVersionConfig> {
    if (id === DEFAULT_TNPDCL_LT_IA_2026_CONFIG.id) {
      return DEFAULT_TNPDCL_LT_IA_2026_CONFIG;
    }
    const record = await prisma.tariffVersion.findUnique({
      where: { id },
      include: { slabs: { orderBy: [{ branch: 'asc' }, { sortOrder: 'asc' }] } },
    });
    if (!record) {
      throw new AppError(`Tariff version ${id} not found`, 404);
    }
    return mapRecordToConfig(record);
  }

  public async listTariffVersions(consumerCategory?: string): Promise<any[]> {
    try {
      const existingCount = await prisma.tariffVersion.count();
      if (existingCount === 0) {
        await this.ensureInitialScheduleSeeded();
      }
      const versions = await prisma.tariffVersion.findMany({
        where: consumerCategory ? { consumerCategory } : undefined,
        orderBy: [{ versionNumber: 'desc' }, { createdAt: 'desc' }],
        include: {
          slabs: { orderBy: [{ branch: 'asc' }, { sortOrder: 'asc' }] },
          auditLogs: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
      });
      return versions.map((v) => ({
        ...mapRecordToConfig(v),
        createdBy: v.createdBy,
        approvedBy: v.approvedBy,
        approvedAt: v.approvedAt,
        createdAt: v.createdAt,
        auditLogs: v.auditLogs,
      }));
    } catch {
      return [DEFAULT_TNPDCL_LT_IA_2026_CONFIG];
    }
  }

  /**
   * Creates a new immutable tariff version in DRAFT status. Historical versions are never overwritten.
   */
  public async createTariffVersion(input: CreateTariffVersionInput, actorId: string) {
    const category = input.consumerCategory || 'LT-IA Domestic';
    const latest = await prisma.tariffVersion.findFirst({
      where: { consumerCategory: category },
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true },
    });
    const nextVersion = (latest?.versionNumber || 0) + 1;
    const code = input.code?.trim() || `TNPDCL-LT-IA-${new Date().getUTCFullYear()}-V${nextVersion}`;

    const candidateConfig: TariffVersionConfig = {
      id: 'pending',
      code,
      name: input.name,
      state: input.state || 'Tamil Nadu',
      discom: input.discom || 'TNPDCL',
      consumerCategory: category,
      billingFrequency: input.billingFrequency || 'BI_MONTHLY',
      currency: 'INR',
      versionNumber: nextVersion,
      status: 'DRAFT',
      verificationStatus: input.verificationStatus || 'PENDING_REGULATORY_VERIFICATION',
      regulatoryOrderRef: input.regulatoryOrderRef || null,
      notes: input.notes || null,
      effectiveFrom: new Date(input.effectiveFrom),
      effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
      fixedChargePaise: input.fixedChargePaise ?? 0,
      taxRateBps: input.taxRateBps ?? 0,
      lowBranchMaxUnits: input.lowBranchMaxUnits ?? 500,
      lowBranchFreeUnits: input.lowBranchFreeUnits ?? 200,
      highBranchFreeUnits: input.highBranchFreeUnits ?? 100,
      slabs: input.slabs,
    };

    const validationErrors = validateTariffConfig(candidateConfig);
    if (validationErrors.length > 0) {
      throw new AppError(`Invalid tariff configuration: ${validationErrors.join('; ')}`, 400);
    }

    const created = await prisma.tariffVersion.create({
      data: {
        code,
        name: candidateConfig.name,
        state: candidateConfig.state,
        discom: candidateConfig.discom,
        consumerCategory: candidateConfig.consumerCategory,
        billingFrequency: candidateConfig.billingFrequency,
        currency: 'INR',
        versionNumber: nextVersion,
        status: 'DRAFT',
        verificationStatus: candidateConfig.verificationStatus,
        regulatoryOrderRef: candidateConfig.regulatoryOrderRef,
        notes: candidateConfig.notes,
        effectiveFrom: new Date(candidateConfig.effectiveFrom),
        effectiveTo: candidateConfig.effectiveTo ? new Date(candidateConfig.effectiveTo) : null,
        fixedChargePaise: candidateConfig.fixedChargePaise,
        taxRateBps: candidateConfig.taxRateBps,
        lowBranchMaxUnits: candidateConfig.lowBranchMaxUnits,
        lowBranchFreeUnits: candidateConfig.lowBranchFreeUnits,
        highBranchFreeUnits: candidateConfig.highBranchFreeUnits,
        createdBy: actorId,
        slabs: {
          create: candidateConfig.slabs.map((s) => ({
            branch: s.branch,
            fromUnit: s.fromUnit,
            toUnit: s.toUnit,
            ratePaise: s.ratePaise,
            isFreeSlab: s.isFreeSlab,
            sortOrder: s.sortOrder,
          })),
        },
        auditLogs: {
          create: {
            action: 'CREATED',
            actorId,
            summary: `Created immutable draft tariff version ${code} (v${nextVersion}) for ${category}.`,
            regulatoryRef: candidateConfig.regulatoryOrderRef,
            snapshotJson: candidateConfig as any,
          },
        },
      },
      include: {
        slabs: { orderBy: [{ branch: 'asc' }, { sortOrder: 'asc' }] },
        auditLogs: { orderBy: { createdAt: 'desc' } },
      },
    });

    return {
      ...mapRecordToConfig(created),
      auditLogs: created.auditLogs,
    };
  }

  /**
   * Approves a DRAFT tariff version for active billing and marks prior overlapping APPROVED versions SUPERSEDED
   * without mutating any historical slab rates or audit entries.
   */
  public async approveTariffVersion(versionId: string, input: ApproveTariffVersionInput) {
    const existing = await prisma.tariffVersion.findUnique({
      where: { id: versionId },
      include: { slabs: { orderBy: [{ branch: 'asc' }, { sortOrder: 'asc' }] } },
    });

    if (!existing) {
      throw new AppError(`Tariff version ${versionId} not found`, 404);
    }
    if (existing.status === 'ARCHIVED') {
      throw new AppError('Archived tariff versions cannot be approved; create a new version instead.', 409);
    }

    const validationErrors = validateTariffConfig(mapRecordToConfig(existing));
    if (validationErrors.length > 0) {
      throw new AppError(`Cannot approve invalid tariff version: ${validationErrors.join('; ')}`, 400);
    }

    return prisma.$transaction(async (tx) => {
      // Mark currently approved overlapping versions of same category as SUPERSEDED (rates remain intact)
      const priorApproved = await tx.tariffVersion.findMany({
        where: {
          id: { not: versionId },
          consumerCategory: existing.consumerCategory,
          status: 'APPROVED',
          ...(existing.effectiveTo ? { effectiveFrom: { lte: existing.effectiveTo } } : {}),
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: existing.effectiveFrom } }],
        },
        include: { slabs: true },
      });

      for (const prior of priorApproved) {
        await tx.tariffVersion.update({
          where: { id: prior.id },
          data: { status: 'SUPERSEDED' },
        });
        await tx.tariffAuditLog.create({
          data: {
            tariffVersionId: prior.id,
            action: 'SUPERSEDED',
            actorId: input.approvedBy,
            summary: `Superseded by tariff version ${existing.code} (v${existing.versionNumber}). Historical slabs preserved unchanged.`,
            regulatoryRef: input.regulatoryOrderRef || prior.regulatoryOrderRef,
            snapshotJson: mapRecordToConfig(prior) as any,
          },
        });
      }

      const nextVerification = input.verificationStatus || existing.verificationStatus;
      const updated = await tx.tariffVersion.update({
        where: { id: versionId },
        data: {
          status: 'APPROVED',
          verificationStatus: nextVerification,
          regulatoryOrderRef: input.regulatoryOrderRef ?? existing.regulatoryOrderRef,
          notes: input.notes ?? existing.notes,
          approvedBy: input.approvedBy,
          approvedAt: new Date(),
        },
        include: {
          slabs: { orderBy: [{ branch: 'asc' }, { sortOrder: 'asc' }] },
        },
      });

      await tx.tariffAuditLog.create({
        data: {
          tariffVersionId: versionId,
          action: 'APPROVED',
          actorId: input.approvedBy,
          summary: `Approved tariff version ${existing.code} (${nextVerification}).`,
          regulatoryRef: updated.regulatoryOrderRef,
          snapshotJson: mapRecordToConfig(updated) as any,
        },
      });

      return mapRecordToConfig(updated);
    });
  }

  public async getTariffAuditHistory(tariffVersionId?: string) {
    return prisma.tariffAuditLog.findMany({
      where: tariffVersionId ? { tariffVersionId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        tariffVersion: {
          select: {
            id: true,
            code: true,
            name: true,
            versionNumber: true,
            status: true,
            verificationStatus: true,
          },
        },
      },
    });
  }
}

export const tariffVersionService = new TariffVersionService();
