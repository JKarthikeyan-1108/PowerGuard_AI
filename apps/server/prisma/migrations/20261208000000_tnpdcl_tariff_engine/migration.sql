-- PowerGuard AI: TNPDCL / TANGEDCO LT-IA Domestic Tariff Engine & e-Bill Predictor Migration
-- Notes:
-- 1. Currency stored in integer paise (1 INR = 100 paise) alongside Float compatibility columns.
-- 2. Initial 2026 TNPDCL LT-IA Domestic schedule is seeded as PENDING_REGULATORY_VERIFICATION
--    until an admin records the verified TNERC tariff order & subsidy order reference.

-- Alter `alerts.type` enum
ALTER TABLE `alerts`
  MODIFY COLUMN `type` ENUM(
    'THEFT_DETECTED',
    'ANOMALY_DETECTED',
    'HIGH_CONSUMPTION',
    'METER_TAMPER',
    'TRANSFORMER_OVERLOAD',
    'OUTAGE',
    'SYSTEM_ERROR',
    'THRESHOLD_APPROACHING',
    'THRESHOLD_EXCEEDED',
    'BUDGET_EXCEEDED'
  ) NOT NULL;

-- Alter `meter_readings` source enum + provenance/cumulative PZEM-004T columns
ALTER TABLE `meter_readings`
  MODIFY COLUMN `source` ENUM('SMART_METER', 'MANUAL', 'ESTIMATED', 'IOT_SENSOR', 'CACHED') NOT NULL DEFAULT 'SMART_METER',
  ADD COLUMN `cumulativeKwh` DOUBLE NULL AFTER `value`,
  ADD COLUMN `provenance` ENUM('LIVE', 'SIMULATED', 'CACHED') NOT NULL DEFAULT 'LIVE' AFTER `source`,
  ADD COLUMN `isDuplicate` BOOLEAN NOT NULL DEFAULT FALSE AFTER `isAnomaly`,
  ADD INDEX `meter_readings_meterId_provenance_timestamp_idx` (`meterId`, `provenance`, `timestamp`);

-- Alter `consumer_profiles` for TNPDCL category & budget threshold
ALTER TABLE `consumer_profiles`
  ADD COLUMN `tariffCategory` VARCHAR(191) NOT NULL DEFAULT 'LT-IA Domestic' AFTER `connectionType`,
  ADD COLUMN `cycleBudgetPaise` INT NULL AFTER `tariffCategory`;

-- Create immutable `tariff_versions`
CREATE TABLE `tariff_versions` (
  `id` VARCHAR(191) NOT NULL,
  `code` VARCHAR(191) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `state` VARCHAR(191) NOT NULL DEFAULT 'Tamil Nadu',
  `discom` VARCHAR(191) NOT NULL DEFAULT 'TNPDCL',
  `consumerCategory` VARCHAR(191) NOT NULL DEFAULT 'LT-IA Domestic',
  `billingFrequency` VARCHAR(191) NOT NULL DEFAULT 'BI_MONTHLY',
  `currency` VARCHAR(191) NOT NULL DEFAULT 'INR',
  `versionNumber` INT NOT NULL,
  `status` ENUM('DRAFT', 'APPROVED', 'SUPERSEDED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
  `verificationStatus` ENUM('PENDING_REGULATORY_VERIFICATION', 'VERIFIED', 'SUPERSEDED') NOT NULL DEFAULT 'PENDING_REGULATORY_VERIFICATION',
  `regulatoryOrderRef` VARCHAR(191) NULL,
  `notes` TEXT NULL,
  `effectiveFrom` DATETIME(3) NOT NULL,
  `effectiveTo` DATETIME(3) NULL,
  `fixedChargePaise` INT NOT NULL DEFAULT 0,
  `taxRateBps` INT NOT NULL DEFAULT 0,
  `lowBranchMaxUnits` INT NOT NULL DEFAULT 500,
  `lowBranchFreeUnits` INT NOT NULL DEFAULT 200,
  `highBranchFreeUnits` INT NOT NULL DEFAULT 100,
  `createdBy` VARCHAR(191) NULL,
  `approvedBy` VARCHAR(191) NULL,
  `approvedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `tariff_versions_code_key` (`code`),
  INDEX `tariff_versions_consumerCategory_status_effectiveFrom_idx` (`consumerCategory`, `status`, `effectiveFrom`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Create `tariff_slab_rules`
CREATE TABLE `tariff_slab_rules` (
  `id` VARCHAR(191) NOT NULL,
  `tariffVersionId` VARCHAR(191) NOT NULL,
  `branch` VARCHAR(191) NOT NULL,
  `fromUnit` INT NOT NULL,
  `toUnit` INT NULL,
  `ratePaise` INT NOT NULL,
  `isFreeSlab` BOOLEAN NOT NULL DEFAULT FALSE,
  `sortOrder` INT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `tariff_slab_rules_tariffVersionId_branch_sortOrder_idx` (`tariffVersionId`, `branch`, `sortOrder`),
  PRIMARY KEY (`id`),
  CONSTRAINT `tariff_slab_rules_tariffVersionId_fkey`
    FOREIGN KEY (`tariffVersionId`) REFERENCES `tariff_versions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Create `tariff_audit_logs`
CREATE TABLE `tariff_audit_logs` (
  `id` VARCHAR(191) NOT NULL,
  `tariffVersionId` VARCHAR(191) NOT NULL,
  `action` VARCHAR(191) NOT NULL,
  `actorId` VARCHAR(191) NULL,
  `summary` TEXT NOT NULL,
  `snapshotJson` JSON NOT NULL,
  `regulatoryRef` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `tariff_audit_logs_tariffVersionId_createdAt_idx` (`tariffVersionId`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `tariff_audit_logs_tariffVersionId_fkey`
    FOREIGN KEY (`tariffVersionId`) REFERENCES `tariff_versions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Create `meter_lifecycle_events`
CREATE TABLE `meter_lifecycle_events` (
  `id` VARCHAR(191) NOT NULL,
  `meterId` VARCHAR(191) NOT NULL,
  `eventType` ENUM('DEVICE_RESTART', 'METER_REPLACEMENT', 'COUNTER_RESET', 'CYCLE_BOUNDARY') NOT NULL,
  `previousReadingKwh` DOUBLE NULL,
  `newBaselineKwh` DOUBLE NOT NULL DEFAULT 0,
  `effectiveAt` DATETIME(3) NOT NULL,
  `notes` TEXT NULL,
  `recordedBy` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `meter_lifecycle_events_meterId_effectiveAt_idx` (`meterId`, `effectiveAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Alter `bill_predictions`
ALTER TABLE `bill_predictions`
  ADD COLUMN `cycleStart` DATETIME(3) NULL AFTER `month`,
  ADD COLUMN `cycleEnd` DATETIME(3) NULL AFTER `cycleStart`,
  ADD COLUMN `tariffVersionId` VARCHAR(191) NULL AFTER `cycleEnd`,
  ADD COLUMN `predictedPaise` INT NULL AFTER `predictedAmount`,
  ADD COLUMN `actualConsumedKwh` DOUBLE NULL AFTER `actualUsage`,
  ADD COLUMN `predictedRemainingKwh` DOUBLE NULL AFTER `actualConsumedKwh`,
  ADD COLUMN `dailyAverageKwh` DOUBLE NULL AFTER `predictedRemainingKwh`,
  ADD COLUMN `remainingDays` INT NULL AFTER `dailyAverageKwh`,
  ADD COLUMN `eligibilityBranch` VARCHAR(191) NULL AFTER `remainingDays`,
  ADD COLUMN `crossingRisk500` BOOLEAN NOT NULL DEFAULT FALSE AFTER `eligibilityBranch`,
  ADD COLUMN `financialImpactPaise` INT NULL AFTER `crossingRisk500`,
  ADD COLUMN `provenanceSummary` JSON NULL AFTER `financialImpactPaise`,
  ADD INDEX `bill_predictions_cycleStart_cycleEnd_idx` (`cycleStart`, `cycleEnd`);

-- Alter `bills`
ALTER TABLE `bills`
  ADD COLUMN `cycleStart` DATETIME(3) NULL AFTER `billingPeriod`,
  ADD COLUMN `cycleEnd` DATETIME(3) NULL AFTER `cycleStart`,
  ADD COLUMN `billingDays` INT NOT NULL DEFAULT 60 AFTER `cycleEnd`,
  ADD COLUMN `currency` VARCHAR(191) NOT NULL DEFAULT 'INR' AFTER `billingDays`,
  ADD COLUMN `tariffVersionId` VARCHAR(191) NULL AFTER `currency`,
  ADD COLUMN `eligibilityBranch` VARCHAR(191) NULL AFTER `tariffVersionId`,
  ADD COLUMN `freeUnitsApplied` DOUBLE NOT NULL DEFAULT 0 AFTER `eligibilityBranch`,
  ADD COLUMN `energyChargesPaise` INT NOT NULL DEFAULT 0 AFTER `totalAmount`,
  ADD COLUMN `fixedChargesPaise` INT NOT NULL DEFAULT 0 AFTER `energyChargesPaise`,
  ADD COLUMN `taxChargesPaise` INT NOT NULL DEFAULT 0 AFTER `fixedChargesPaise`,
  ADD COLUMN `totalPaise` INT NOT NULL DEFAULT 0 AFTER `taxChargesPaise`,
  ADD COLUMN `slabBreakdownJson` JSON NULL AFTER `totalPaise`,
  ADD COLUMN `provenanceBreakdown` JSON NULL AFTER `slabBreakdownJson`,
  ADD COLUMN `budgetLimitPaise` INT NULL AFTER `provenanceBreakdown`,
  ADD COLUMN `reconciledActualPaise` INT NULL AFTER `budgetLimitPaise`,
  ADD COLUMN `reconciledActualUnits` DOUBLE NULL AFTER `reconciledActualPaise`,
  ADD COLUMN `reconciledAt` DATETIME(3) NULL AFTER `reconciledActualUnits`,
  ADD COLUMN `reconciliationNotes` TEXT NULL AFTER `reconciledAt`,
  ADD INDEX `bills_tariffVersionId_idx` (`tariffVersionId`),
  ADD CONSTRAINT `bills_tariffVersionId_fkey`
    FOREIGN KEY (`tariffVersionId`) REFERENCES `tariff_versions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
