// ─────────────────────────────────────────────────────
// PowerGuard TypeScript Types
// ─────────────────────────────────────────────────────

export type UserRole = 'CONSUMER' | 'UTILITY_OFFICER' | 'ADMIN' | 'SUPER_ADMIN';
export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'PENDING';
export type MeterType = 'RESIDENTIAL' | 'COMMERCIAL' | 'INDUSTRIAL';
export type MeterStatus = 'ACTIVE' | 'INACTIVE' | 'FAULTY' | 'TAMPERED' | 'MAINTENANCE';
export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type AlertStatus = 'NEW' | 'ACKNOWLEDGED' | 'INVESTIGATING' | 'RESOLVED' | 'FALSE_ALARM';
export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  avatar?: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  lastLoginAt?: string;
  createdAt: string;
  consumerProfile?: ConsumerProfile;
  utilityOfficer?: UtilityOfficer;
}

export interface ConsumerProfile {
  id: string;
  userId: string;
  accountNumber: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  areaId?: string;
  tariffRate: number;
  connectionType: MeterType;
  area?: Area;
  meters?: Meter[];
}

export interface UtilityOfficer {
  id: string;
  userId: string;
  employeeId: string;
  department: string;
  designation: string;
  jurisdiction?: string;
}

export interface Meter {
  id: string;
  serialNumber: string;
  type: MeterType;
  status: MeterStatus;
  consumerId?: string;
  transformerId?: string;
  latitude?: number;
  longitude?: number;
  installDate: string;
  lastReadingAt?: string;
  firmwareVersion?: string;
  consumer?: ConsumerProfile;
  transformer?: Transformer;
  _count?: { readings: number; alerts: number };
}

export interface MeterReading {
  id: string;
  meterId: string;
  value: number;
  voltage?: number;
  current?: number;
  powerFactor?: number;
  frequency?: number;
  timestamp: string;
  source: string;
  isAnomaly: boolean;
}

export interface Alert {
  id: string;
  type: string;
  severity: AlertSeverity;
  status: AlertStatus;
  title: string;
  description: string;
  meterId?: string;
  userId?: string;
  createdAt: string;
  resolvedAt?: string;
  meter?: { serialNumber: string; type: string };
  user?: { firstName: string; lastName: string; email: string };
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: string;
  read: boolean;
  actionUrl?: string;
  createdAt: string;
}

export interface Transformer {
  id: string;
  name: string;
  serialNumber: string;
  capacity: number;
  currentLoad: number;
  loadPercent: number;
  latitude: number;
  longitude: number;
  areaId?: string;
  status: string;
  area?: Area;
  _count?: { meters: number };
}

export interface Area {
  id: string;
  name: string;
  code: string;
  riskLevel: RiskLevel;
  population?: number;
  totalMeters: number;
  _count?: { consumers: number; transformers: number };
}

export interface BillPrediction {
  id: string;
  consumerId: string;
  month: string;
  predictedAmount: number;
  actualAmount?: number;
  predictedUsage: number;
  actualUsage?: number;
  modelVersion: string;
  confidence?: number;
}

export interface TheftPrediction {
  id: string;
  meterId: string;
  probability: number;
  riskLevel: RiskLevel;
  modelVersion: string;
  flags?: Record<string, boolean>;
  createdAt: string;
}

export interface EnergyForecast {
  id: string;
  areaId?: string;
  forecastDate: string;
  period: string;
  predictedDemand: number;
  actualDemand?: number;
  peakDemand?: number;
  confidence?: number;
}

export interface AuditLog {
  id: string;
  userId?: string;
  action: string;
  resource: string;
  resourceId?: string;
  details?: Record<string, any>;
  ipAddress?: string;
  timestamp: string;
  user?: { email: string; firstName: string; lastName: string; role: string };
}

export interface DashboardStats {
  totalConsumers?: number;
  totalMeters?: number;
  activeMeters?: number;
  totalAlerts?: number;
  newAlerts?: number;
  criticalAlerts?: number;
  theftDetections?: number;
  monthlyConsumption?: number;
  totalConsumption?: number;
  avgDailyUsage?: number;
  activeAlerts?: number;
  predictedBill?: number;
  readings?: MeterReading[];
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface AuthResponse {
  user: User;
}

export interface TariffSlabConfigDto {
  branch: 'LOW_UPTO_500' | 'HIGH_ABOVE_500';
  fromUnit: number;
  toUnit: number | null;
  ratePaise: number;
  isFreeSlab: boolean;
  sortOrder: number;
}

export interface TariffVersionDto {
  id: string;
  code: string;
  name: string;
  state: string;
  discom: string;
  consumerCategory: string;
  billingFrequency: string;
  currency: 'INR';
  versionNumber: number;
  status: 'DRAFT' | 'APPROVED' | 'SUPERSEDED' | 'ARCHIVED';
  verificationStatus: 'PENDING_REGULATORY_VERIFICATION' | 'VERIFIED' | 'SUPERSEDED';
  regulatoryOrderRef?: string | null;
  notes?: string | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  fixedChargePaise: number;
  taxRateBps: number;
  lowBranchMaxUnits: number;
  lowBranchFreeUnits: number;
  highBranchFreeUnits: number;
  slabs: TariffSlabConfigDto[];
  approvedBy?: string | null;
  approvedAt?: string | null;
}

export interface CalculatedSlabLineDto {
  branch: 'LOW_UPTO_500' | 'HIGH_ABOVE_500';
  fromUnit: number;
  toUnit: number | null;
  label: string;
  consumedUnits: number;
  ratePaise: number;
  rateInr: number;
  chargePaise: number;
  chargeInr: number;
  isFreeSlab: boolean;
}

export interface TariffCalculationDto {
  currency: 'INR';
  consumerCategory: string;
  billingFrequency: string;
  rawInputUnitsKwh: number;
  billedUnitsKwh: number;
  unitRoundingMode: string;
  eligibilityBranch: 'LOW_UPTO_500' | 'HIGH_ABOVE_500';
  eligibilityLabel: string;
  freeUnitsAllowance: number;
  freeUnitsConsumed: number;
  slabs: CalculatedSlabLineDto[];
  energyChargesPaise: number;
  energyChargesInr: number;
  fixedChargesPaise: number;
  fixedChargesInr: number;
  taxRateBps: number;
  taxChargesPaise: number;
  taxChargesInr: number;
  totalPaise: number;
  totalInr: number;
  tariffVersion: {
    id: string;
    code: string;
    name: string;
    versionNumber: number;
    status: string;
    verificationStatus: string;
    regulatoryOrderRef: string | null;
    effectiveFrom: string;
  };
  cliffImpact: {
    thresholdUnits: number;
    atThresholdTotalPaise: number;
    aboveThresholdFirstUnitTotalPaise: number;
    cliffJumpPaise: number;
    cliffJumpInr: number;
    lostSubsidyUnits: number;
    explanation: string;
  };
}

export interface BillingAlertDto {
  type:
    | 'THRESHOLD_APPROACHING'
    | 'THRESHOLD_EXCEEDED'
    | 'HIGH_CONSUMPTION'
    | 'BUDGET_EXCEEDED'
    | 'ANOMALY_DETECTED';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  title: string;
  description: string;
  financialImpactPaise?: number;
  metadata?: Record<string, any>;
}

export interface EBillPredictionDto {
  consumerId: string;
  accountNumber: string;
  tariffCategory: string;
  cycle: {
    start: string;
    end: string;
    label: string;
    totalDays: number;
    elapsedDays: number;
    remainingDays: number;
  };
  telemetry: {
    authoritativeProvenance: 'LIVE' | 'SIMULATED' | 'CACHED' | 'NONE';
    consumedKwh: number;
    liveKwh: number;
    simulatedKwh: number;
    cachedKwh: number;
    mixedProvenanceDetected: boolean;
    dailyAverageKwh: number;
    quality: {
      duplicateCount: number;
      outOfOrderCount: number;
      missingGapCount: number;
      implicitResetCount: number;
      explicitResetCount: number;
      meterReplacementCount: number;
      warnings: string[];
    };
  };
  currentEstimate: TariffCalculationDto;
  previousCycle: {
    billId: string | null;
    billingPeriod: string | null;
    usageKwh: number | null;
    totalInr: number | null;
    totalPaise: number | null;
    reconciledActualInr: number | null;
    usageDeltaKwh: number | null;
    amountDeltaInr: number | null;
  } | null;
  cycleBudgetInr: number | null;
  cycleBudgetPaise: number | null;
  prediction: {
    predictedRemainingKwh: number;
    predictedTotalKwh: number;
    dailyAverageKwh: number;
    projectedDailyKwh: number;
    likelyToExceed500: boolean;
    unitsTo500Threshold: number;
    modelUsed: string;
    uncertaintyRangeKwh: {
      low_kwh: number;
      high_kwh: number;
      half_width_kwh: number;
      confidence_level: number;
    } | null;
    evaluationMetrics: Record<string, any>;
    predictedBill: TariffCalculationDto;
  };
  alerts: BillingAlertDto[];
}

// Sidebar navigation
export interface NavItem {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  children?: NavItem[];
}
