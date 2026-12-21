'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/hooks/use-auth';
import api from '@/lib/api';
import { createSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabase/client';
import {
  buildDemoEBillPrediction,
  calculateLocalTnpdclPreview,
  formatInr,
  formatInrFromPaise,
} from '@/lib/tnpdclTariff';
import {
  NormalizedBillRecord,
  buildSupabaseReconcilePayload,
  normalizeSupabaseBillRow,
} from '@/lib/billingAdminHelpers';
import { EBillPredictionDto, TariffCalculationDto } from '@/types';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Calculator,
  Calendar,
  CheckCircle2,
  Cpu,
  Loader2,
  Receipt,
  ShieldCheck,
  TrendingUp,
  Wallet,
  Zap,
} from 'lucide-react';

interface PredictionSnapshotRecord {
  id: string;
  createdAt: string;
  predictedUsage: number;
  predictedPaise?: number | null;
  predictedAmount?: number | null;
  modelVersion: string;
}

const LOCAL_BUDGET_STORAGE_KEY = 'powerguard_local_cycle_budget_inr';

function readLocalFallbackBudgetInr(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_BUDGET_STORAGE_KEY);
    if (raw === null || raw === '') return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocalFallbackBudgetInr(budgetInr: number | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (budgetInr === null) {
      localStorage.removeItem(LOCAL_BUDGET_STORAGE_KEY);
    } else {
      localStorage.setItem(LOCAL_BUDGET_STORAGE_KEY, String(budgetInr));
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function applyLocalBudgetToPrediction(
  payload: EBillPredictionDto,
  budgetInr: number | null
): EBillPredictionDto {
  const budgetPaise = budgetInr !== null ? Math.round(budgetInr * 100) : null;
  const nonBudgetAlerts = payload.alerts.filter((a) => a.type !== 'BUDGET_EXCEEDED');
  const predictedPaise = payload.prediction.predictedBill.totalPaise;
  const updatedAlerts = [...nonBudgetAlerts];
  if (budgetPaise !== null && predictedPaise > budgetPaise) {
    updatedAlerts.push({
      type: 'BUDGET_EXCEEDED',
      severity: 'HIGH',
      title: 'Bi-Monthly Budget Threshold Exceeded',
      description: `Predicted final bill (${formatInrFromPaise(predictedPaise)}) exceeds your ${formatInrFromPaise(budgetPaise)} budget by ${formatInrFromPaise(predictedPaise - budgetPaise)}.`,
      financialImpactPaise: predictedPaise - budgetPaise,
    });
  }
  return {
    ...payload,
    cycleBudgetInr: budgetInr,
    cycleBudgetPaise: budgetPaise,
    alerts: updatedAlerts,
  };
}

export default function ConsumerBillingPage() {
  const { user } = useAuth();
  const [data, setData] = useState<EBillPredictionDto | null>(null);
  const [bills, setBills] = useState<NormalizedBillRecord[]>([]);
  const [predictions, setPredictions] = useState<PredictionSnapshotRecord[]>([]);
  const [isDemoFallback, setIsDemoFallback] = useState(false);
  const [backendMode, setBackendMode] = useState<'express' | 'supabase' | 'demo'>('express');
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Interactive calculator
  const [calcUnits, setCalcUnits] = useState<string>('501');
  const [calcResult, setCalcResult] = useState<TariffCalculationDto | null>(null);
  const [calculating, setCalculating] = useState(false);

  // Budget configuration
  const [budgetInput, setBudgetInput] = useState<string>('');
  const [savingBudget, setSavingBudget] = useState(false);

  // Actual bill reconciliation
  const [actualAmountInput, setActualAmountInput] = useState<string>('');
  const [actualUnitsInput, setActualUnitsInput] = useState<string>('');
  const [reconcileNotes, setReconcileNotes] = useState<string>('');
  const [reconciling, setReconciling] = useState(false);

  const loadBillingWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [predictRes, billsRes, historyRes] = await Promise.all([
        api.get('/billing/predict'),
        api.get('/billing/consumer/me').catch(() => ({ data: { data: [] } })),
        api.get('/billing/predictions/me').catch(() => ({ data: { data: [] } })),
      ]);
      const payload: EBillPredictionDto = predictRes.data.data;
      setData(payload);
      setBills((billsRes.data?.data || []) as NormalizedBillRecord[]);
      setPredictions((historyRes.data?.data || []) as PredictionSnapshotRecord[]);
      setBudgetInput(payload.cycleBudgetInr !== null && payload.cycleBudgetInr !== undefined ? String(payload.cycleBudgetInr) : '');
      setCalcResult((prev) => prev ?? calculateLocalTnpdclPreview(501));
      setSelectedDeviceId(null);
      setBackendMode('express');
      setIsDemoFallback(false);
    } catch {
      let supabaseEmail: string | undefined;
      let loadedFromSupabaseGateway = false;

      if (typeof window !== 'undefined' && isSupabaseConfigured()) {
        try {
          const supabase = createSupabaseBrowserClient();
          const { data: sessionData } = await supabase.auth.getSession();
          const session = sessionData.session;
          supabaseEmail = session?.user?.email;

          if (session?.access_token) {
            const { data: devRows } = await supabase
              .from('devices')
              .select('id')
              .order('created_at', { ascending: false })
              .limit(1);

            const primaryDeviceId = devRows?.[0]?.id;
            if (primaryDeviceId) {
              const authHeaders = { Authorization: `Bearer ${session.access_token}` };
              const [sbPredictRes, sbHistoryRes, sbBillsRes] = await Promise.all([
                api.post(
                  `/integration/supabase/devices/${primaryDeviceId}/predict-cycle`,
                  {},
                  { headers: authHeaders }
                ),
                api
                  .get(`/integration/supabase/devices/${primaryDeviceId}/predictions`, {
                    headers: authHeaders,
                  })
                  .catch(() => ({ data: { data: [] } })),
                supabase
                  .from('bills')
                  .select(
                    'id, device_id, cycle_start, cycle_end, actual_units_kwh, computed_paise, official_bill_paise, variance_paise, tariff_verification_status, regulatory_order_ref, status, reconciled_at, created_at'
                  )
                  .eq('device_id', primaryDeviceId)
                  .order('cycle_start', { ascending: false })
                  .limit(20),
              ]);

              const rawPayload: EBillPredictionDto = sbPredictRes.data.data;
              const localBudget = readLocalFallbackBudgetInr();
              const finalPayload =
                rawPayload.cycleBudgetInr === null && localBudget !== null
                  ? applyLocalBudgetToPrediction(rawPayload, localBudget)
                  : rawPayload;

              const mappedSnapshots: PredictionSnapshotRecord[] = Array.isArray(sbHistoryRes.data?.data)
                ? sbHistoryRes.data.data.map((row: Record<string, unknown>) => ({
                    id: String(row.id ?? ''),
                    createdAt: String(row.created_at ?? new Date().toISOString()),
                    predictedUsage: Number(row.predicted_total_kwh ?? 0),
                    predictedPaise: Number(row.predicted_paise ?? 0),
                    modelVersion: String(row.model_version ?? 'SupabaseCycle'),
                  }))
                : [];

              const mappedBills: NormalizedBillRecord[] = Array.isArray(sbBillsRes.data)
                ? sbBillsRes.data.map((row) =>
                    normalizeSupabaseBillRow(row as unknown as Record<string, unknown>)
                  )
                : [];

              setData(finalPayload);
              setBills(mappedBills);
              setPredictions(mappedSnapshots);
              setSelectedDeviceId(primaryDeviceId);
              setBudgetInput(
                finalPayload.cycleBudgetInr !== null && finalPayload.cycleBudgetInr !== undefined
                  ? String(finalPayload.cycleBudgetInr)
                  : ''
              );
              setCalcResult((prev) => prev ?? calculateLocalTnpdclPreview(501));
              setBackendMode('supabase');
              setIsDemoFallback(false);
              loadedFromSupabaseGateway = true;
            }
          }
        } catch {
          // Fall back to deterministic offline demo preview
        }
      }

      if (!loadedFromSupabaseGateway) {
        const rawDemo = buildDemoEBillPrediction(supabaseEmail || user?.email || 'TN-DEMO-001');
        const localBudget = readLocalFallbackBudgetInr();
        const demo =
          localBudget !== null ? applyLocalBudgetToPrediction(rawDemo, localBudget) : rawDemo;
        setData(demo);
        setBills([]);
        setPredictions([]);
        setSelectedDeviceId(null);
        setBudgetInput(demo.cycleBudgetInr !== null && demo.cycleBudgetInr !== undefined ? String(demo.cycleBudgetInr) : '');
        setCalcResult((prev) => prev ?? calculateLocalTnpdclPreview(501));
        setBackendMode('demo');
        setIsDemoFallback(true);
      }
    } finally {
      setLoading(false);
    }
  }, [user?.email]);

  useEffect(() => {
    loadBillingWorkspace();
  }, [loadBillingWorkspace]);

  const calculateForUnits = async (units: number) => {
    if (!Number.isFinite(units) || units < 0) {
      toast.error('Enter a valid non-negative unit consumption value.');
      return;
    }
    setCalculating(true);
    try {
      if (backendMode === 'express') {
        const res = await api.post('/billing/calculate', { totalUnitsKwh: units });
        setCalcResult(res.data.data);
      } else if (backendMode === 'supabase') {
        const res = await api.post('/integration/supabase/calculate-tariff', {
          totalUnitsKwh: units,
        });
        const unwrapped = (res.data?.data?.calculation ?? res.data?.data) as
          | TariffCalculationDto
          | undefined;
        setCalcResult(
          unwrapped && Array.isArray(unwrapped.slabs)
            ? unwrapped
            : calculateLocalTnpdclPreview(units)
        );
      } else {
        setCalcResult(calculateLocalTnpdclPreview(units));
      }
    } catch {
      setCalcResult(calculateLocalTnpdclPreview(units));
    } finally {
      setCalculating(false);
    }
  };

  const handleCalculateWhatIf = async () => {
    await calculateForUnits(Number(calcUnits));
  };

  const handleSaveBudget = async () => {
    const parsed = budgetInput.trim() === '' ? null : Number(budgetInput);
    if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) {
      toast.error('Enter a valid non-negative INR budget amount.');
      return;
    }
    setSavingBudget(true);
    try {
      if (backendMode !== 'express') {
        throw new Error('Express budget endpoint unavailable in current mode');
      }
      await api.patch('/billing/consumer/me/budget', { budgetInr: parsed });
      writeLocalFallbackBudgetInr(null);
      toast.success('Bi-monthly budget threshold updated.');
      await loadBillingWorkspace();
    } catch {
      writeLocalFallbackBudgetInr(parsed);
      setData((prev) => (prev ? applyLocalBudgetToPrediction(prev, parsed) : prev));
      toast.warning('Live backend unavailable — budget threshold saved locally in this browser only.');
    } finally {
      setSavingBudget(false);
    }
  };

  const handleReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(actualAmountInput);
    const units = actualUnitsInput.trim() !== '' ? Number(actualUnitsInput) : undefined;
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error('Enter a valid INR bill amount.');
      return;
    }
    if (units !== undefined && (!Number.isFinite(units) || units < 0)) {
      toast.error('Enter a valid non-negative utility billed kWh amount.');
      return;
    }
    setReconciling(true);
    try {
      if (backendMode === 'supabase') {
        if (!selectedDeviceId || !data?.cycle) {
          toast.error('Register an ESP32 device in Supabase IoT Monitor before reconciling.');
          return;
        }
        const sbPayload = buildSupabaseReconcilePayload({
          selectedDeviceId,
          cycleStart: data.cycle.start,
          cycleEnd: data.cycle.end,
          units: units ?? data.telemetry.consumedKwh,
          officialBillAmountInr: amount,
          notes: reconcileNotes,
        });
        const res = await api.post('/integration/supabase/bills/reconcile', sbPayload);
        const resData = res.data?.data as
          | {
              varianceInr?: number;
              variancePaise?: number;
              bill?: Record<string, unknown>;
            }
          | undefined;
        const varianceInr =
          typeof resData?.varianceInr === 'number'
            ? resData.varianceInr
            : typeof resData?.variancePaise === 'number'
              ? resData.variancePaise / 100
              : typeof resData?.bill?.variance_paise === 'number'
                ? resData.bill.variance_paise / 100
                : 0;
        if (resData?.bill) {
          const normalizedBill = normalizeSupabaseBillRow(resData.bill);
          setBills((prev) => [
            normalizedBill,
            ...prev.filter((b) => b.id !== normalizedBill.id),
          ]);
        }
        toast.success(`Reconciled! Variance vs estimate: ${formatInr(varianceInr)}`);
      } else {
        const res = await api.post('/billing/reconcile', {
          consumerId: 'me',
          cycleStart: data?.cycle.start,
          cycleEnd: data?.cycle.end,
          actualAmountInr: amount,
          actualUnitsKwh: units,
          notes: reconcileNotes || undefined,
        });
        toast.success(
          `Reconciled! Variance vs estimate: ${formatInr(res.data.data.varianceInr)}`
        );
      }
      setActualAmountInput('');
      setActualUnitsInput('');
      setReconcileNotes('');
      await loadBillingWorkspace();
    } catch (err: unknown) {
      const responseData =
        typeof err === 'object' && err !== null && 'response' in err
          ? (err as { response?: { data?: { message?: unknown; error?: unknown } } }).response?.data
          : undefined;
      const message =
        typeof responseData?.message === 'string'
          ? responseData.message
          : typeof responseData?.error === 'string'
            ? responseData.error
            : 'Failed to record bill reconciliation.';
      toast.error(message);
    } finally {
      setReconciling(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex justify-center items-center h-[55vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const { currentEstimate, prediction, telemetry, cycle, previousCycle, alerts } = data;
  const threshold = currentEstimate.cliffImpact.thresholdUnits;
  const progressTo500 = Math.min(100, Math.round((telemetry.consumedKwh / threshold) * 100));
  const predictedProgressTo500 = Math.min(
    100,
    Math.round((prediction.predictedTotalKwh / threshold) * 100)
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-10">
      {/* Header + Regulatory/Provenance Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight">
              TNPDCL Current e-Bill Predictor
            </h1>
            <Badge variant="outline">{data.tariffCategory} · Bi-Monthly</Badge>
            <Badge
              variant={telemetry.authoritativeProvenance === 'LIVE' ? 'default' : 'secondary'}
            >
              Telemetry: {telemetry.authoritativeProvenance}
            </Badge>
            {isDemoFallback && (
              <Badge variant="destructive">Offline Demo Preview</Badge>
            )}
          </div>
          <p className="text-muted-foreground mt-1">
            Tamil Nadu Domestic slab billing ({cycle.label}) · Cycle Days{' '}
            {cycle.elapsedDays}/{cycle.totalDays} ({cycle.remainingDays} days remaining)
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Link href="/iot-monitor">
            <Button variant="outline" size="sm" className="gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-emerald-500" />
              Supabase IoT Monitor
            </Button>
          </Link>
          <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/60 px-3 py-2 rounded-md border">
            <ShieldCheck className="h-4 w-4 text-amber-500 shrink-0" />
            <span>
              Schedule: <strong className="text-foreground">{currentEstimate.tariffVersion.code}</strong> ·{' '}
              {currentEstimate.tariffVersion.verificationStatus.replace(/_/g, ' ')}
            </span>
          </div>
        </div>
      </div>

      {/* Verification & Mixed Provenance Notice */}
      {currentEstimate.tariffVersion.verificationStatus === 'PENDING_REGULATORY_VERIFICATION' && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
          <div>
            <span className="font-semibold text-amber-400">Tariff Verification Pending:</span>{' '}
            Calculations use the initial configurable 2026 TNPDCL LT-IA Domestic schedule.
            Official TNERC tariff order, subsidy order, fixed charges, and electricity duty verification
            is required before utility settlement.
          </div>
        </div>
      )}

      {/* Alerts Section (Approaching / Exceeding 500 Cliff, High Usage, Budget) */}
      {alerts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {alerts.map((alert, idx) => (
            <Card
              key={`${alert.type}-${idx}`}
              className={
                alert.severity === 'CRITICAL' || alert.severity === 'HIGH'
                  ? 'border-red-500/40 bg-red-500/5'
                  : 'border-amber-500/40 bg-amber-500/5'
              }
            >
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-red-500 shrink-0" />
                    {alert.title}
                  </CardTitle>
                  <Badge variant={alert.severity === 'CRITICAL' ? 'destructive' : 'secondary'}>
                    {alert.severity}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-1">
                <p>{alert.description}</p>
                {alert.financialImpactPaise !== undefined && (
                  <p className="font-medium text-foreground">
                    Estimated financial impact: {formatInrFromPaise(alert.financialImpactPaise)}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* KPI Row: Accrued Bill vs Predicted Final Bill vs Consumption vs Subsidy Branch */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Receipt className="h-4 w-4 text-primary" /> Current Accrued Bill
            </CardDescription>
            <CardTitle className="text-3xl font-bold text-primary">
              {formatInrFromPaise(currentEstimate.totalPaise)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-1">
            <div>Actual recorded: <strong className="text-foreground">{telemetry.consumedKwh.toFixed(2)} kWh</strong></div>
            <div>Branch: {currentEstimate.eligibilityLabel}</div>
          </CardContent>
        </Card>

        <Card className={prediction.likelyToExceed500 ? 'border-orange-500/40' : 'border-emerald-500/40'}>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-orange-500" /> Predicted Final Bill
            </CardDescription>
            <CardTitle className="text-3xl font-bold">
              {formatInrFromPaise(prediction.predictedBill.totalPaise)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-1">
            <div>
              Predicted total: <strong className="text-foreground">{prediction.predictedTotalKwh.toFixed(1)} kWh</strong>{' '}
              (+{prediction.predictedRemainingKwh.toFixed(1)} remaining)
            </div>
            <div>Subsidy branch: <strong className="text-foreground">{prediction.predictedBill.eligibilityLabel}</strong></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Zap className="h-4 w-4 text-blue-500" /> Daily Pace & Horizon
            </CardDescription>
            <CardTitle className="text-3xl font-bold">
              {prediction.dailyAverageKwh.toFixed(2)} <span className="text-base font-normal text-muted-foreground">kWh/day</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-1">
            <div>Remaining days: <strong className="text-foreground">{cycle.remainingDays}</strong></div>
            <div>Units left to {threshold}: <strong className="text-foreground">{prediction.unitsTo500Threshold.toFixed(1)} kWh</strong></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-emerald-500" /> Previous Cycle Comparison
            </CardDescription>
            <CardTitle className="text-3xl font-bold">
              {previousCycle?.totalPaise !== null && previousCycle?.totalPaise !== undefined
                ? formatInrFromPaise(previousCycle.totalPaise)
                : 'N/A'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-1">
            {previousCycle ? (
              <>
                <div>Prev usage: <strong className="text-foreground">{previousCycle.usageKwh?.toFixed(1)} kWh</strong></div>
                <div>
                  Projected delta:{' '}
                  <strong className={Number(previousCycle.amountDeltaInr) > 0 ? 'text-red-500' : 'text-emerald-500'}>
                    {Number(previousCycle.amountDeltaInr) > 0 ? '+' : ''}
                    {formatInr(previousCycle.amountDeltaInr || 0)}
                  </strong>
                </div>
              </>
            ) : (
              <div>No previous bi-monthly cycle bill recorded yet.</div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 500-Unit Subsidy Cliff Meter */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">500-Unit Bi-Monthly Subsidy Threshold Tracker</CardTitle>
              <CardDescription>{currentEstimate.cliffImpact.explanation}</CardDescription>
            </div>
            <Badge variant={prediction.likelyToExceed500 ? 'destructive' : 'default'}>
              {prediction.likelyToExceed500 ? 'Projected Above 500 Cliff' : 'Within 200 Free-Unit Branch'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>Current Recorded ({telemetry.consumedKwh.toFixed(1)} / {threshold} kWh)</span>
              <span>{progressTo500}%</span>
            </div>
            <Progress value={progressTo500} className="h-2" />
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>Predicted Cycle End ({prediction.predictedTotalKwh.toFixed(1)} / {threshold} kWh)</span>
              <span>{predictedProgressTo500}%</span>
            </div>
            <Progress value={predictedProgressTo500} className="h-2" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-muted/40 p-3 rounded-lg border">
            <div>
              <span className="text-muted-foreground">AI Forecast Model:</span>{' '}
              <strong className="text-foreground">{prediction.modelUsed}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">Uncertainty Range:</span>{' '}
              {prediction.uncertaintyRangeKwh ? (
                <strong className="text-foreground">
                  {prediction.uncertaintyRangeKwh.low_kwh}–{prediction.uncertaintyRangeKwh.high_kwh} kWh (95% CI)
                </strong>
              ) : (
                <span>Omitted — {prediction.evaluationMetrics?.validation_note || 'insufficient validated daily points'}</span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Tabs: Slab Breakdown, What-If Calculator, Reconciliation & History */}
      <Tabs defaultValue="slabs" className="space-y-4">
        <TabsList>
          <TabsTrigger value="slabs">Slab Breakdown & Telemetry</TabsTrigger>
          <TabsTrigger value="calculator">Tariff What-If Calculator</TabsTrigger>
          <TabsTrigger value="reconcile">Budget & Bill Reconciliation</TabsTrigger>
          <TabsTrigger value="history">Bills & Prediction History</TabsTrigger>
        </TabsList>

        <TabsContent value="slabs" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Predicted Final Bill Slabs ({prediction.predictedTotalKwh.toFixed(1)} kWh)</CardTitle>
                <CardDescription>
                  Branch selected before slabbing: {prediction.predictedBill.eligibilityLabel}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Slab (Units)</TableHead>
                      <TableHead className="text-right">Units</TableHead>
                      <TableHead className="text-right">Rate</TableHead>
                      <TableHead className="text-right">Charge</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {prediction.predictedBill.slabs.map((slab) => (
                      <TableRow key={`pred-${slab.label}`}>
                        <TableCell className="font-medium">
                          {slab.label}{' '}
                          {slab.isFreeSlab && (
                            <Badge variant="outline" className="ml-1 text-[10px]">
                              FREE
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">{slab.consumedUnits.toFixed(2)}</TableCell>
                        <TableCell className="text-right">
                          {slab.isFreeSlab ? '₹0.00' : formatInrFromPaise(slab.ratePaise)}
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {formatInrFromPaise(slab.chargePaise)}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-muted/50 font-bold">
                      <TableCell colSpan={3}>Total Predicted Payable (INR)</TableCell>
                      <TableCell className="text-right text-primary">
                        {formatInrFromPaise(prediction.predictedBill.totalPaise)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Current Accrued Bill Slabs & Telemetry Quality</CardTitle>
                <CardDescription>
                  Branch: {currentEstimate.eligibilityLabel} · Provenance:{' '}
                  {telemetry.authoritativeProvenance}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Slab (Units)</TableHead>
                      <TableHead className="text-right">Units</TableHead>
                      <TableHead className="text-right">Rate</TableHead>
                      <TableHead className="text-right">Charge</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {currentEstimate.slabs.map((slab) => (
                      <TableRow key={`curr-${slab.label}`}>
                        <TableCell className="font-medium">{slab.label}</TableCell>
                        <TableCell className="text-right">{slab.consumedUnits.toFixed(2)}</TableCell>
                        <TableCell className="text-right">
                          {slab.isFreeSlab ? '₹0.00' : formatInrFromPaise(slab.ratePaise)}
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {formatInrFromPaise(slab.chargePaise)}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-muted/50 font-bold">
                      <TableCell colSpan={3}>Current Accrued Payable (INR)</TableCell>
                      <TableCell className="text-right">
                        {formatInrFromPaise(currentEstimate.totalPaise)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>

                <div className="text-xs bg-muted/40 p-3 rounded-md border space-y-1">
                  <div className="font-semibold text-foreground">PZEM-004T Provenance & Data Health</div>
                  <div className="flex flex-wrap gap-3 text-muted-foreground">
                    <span>LIVE: {telemetry.liveKwh.toFixed(2)} kWh</span>
                    <span>SIMULATED: {telemetry.simulatedKwh.toFixed(2)} kWh</span>
                    <span>CACHED: {telemetry.cachedKwh.toFixed(2)} kWh</span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-muted-foreground">
                    <span>Duplicates filtered: {telemetry.quality.duplicateCount}</span>
                    <span>Resets: {telemetry.quality.implicitResetCount + telemetry.quality.explicitResetCount}</span>
                    <span>Replacements: {telemetry.quality.meterReplacementCount}</span>
                    <span>Gaps: {telemetry.quality.missingGapCount}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="calculator">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Calculator className="h-4 w-4 text-primary" /> Deterministic TNPDCL Tariff Simulator
              </CardTitle>
              <CardDescription>
                Test bi-monthly consumption (try 500 vs 501 units to inspect the 100-unit subsidy cliff).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-56">
                  <Label htmlFor="calc-units">Bi-Monthly Units (kWh)</Label>
                  <Input
                    id="calc-units"
                    type="number"
                    min="0"
                    step="0.01"
                    value={calcUnits}
                    onChange={(e) => setCalcUnits(e.target.value)}
                  />
                </div>
                <Button onClick={handleCalculateWhatIf} disabled={calculating}>
                  {calculating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  Calculate Bill
                </Button>
                {[100, 150, 200, 400, 500, 501, 600, 800, 1000, 1001].map((preset) => (
                  <Button
                    key={preset}
                    variant="outline"
                    size="sm"
                    disabled={calculating}
                    onClick={() => {
                      setCalcUnits(String(preset));
                      void calculateForUnits(preset);
                    }}
                  >
                    {preset} u
                  </Button>
                ))}
              </div>

              {calcResult && (
                <div className="border rounded-lg p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs text-muted-foreground">Eligibility Branch</div>
                      <div className="font-semibold">{calcResult.eligibilityLabel}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-muted-foreground">Estimated Payable</div>
                      <div className="text-2xl font-bold text-primary">
                        {formatInrFromPaise(calcResult.totalPaise)}
                      </div>
                    </div>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Slab</TableHead>
                        <TableHead className="text-right">Consumed</TableHead>
                        <TableHead className="text-right">Rate</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {calcResult.slabs.map((s) => (
                        <TableRow key={`sim-${s.label}`}>
                          <TableCell>{s.label}</TableCell>
                          <TableCell className="text-right">{s.consumedUnits}</TableCell>
                          <TableCell className="text-right">{formatInrFromPaise(s.ratePaise)}</TableCell>
                          <TableCell className="text-right font-medium">
                            {formatInrFromPaise(s.chargePaise)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reconcile" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Wallet className="h-4 w-4 text-primary" /> Bi-Monthly Budget Alert Threshold
              </CardTitle>
              <CardDescription>
                Receive automatic alerts whenever your predicted cycle bill crosses this INR cap.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="budget-inr">Cycle Budget Cap (INR)</Label>
                <Input
                  id="budget-inr"
                  type="number"
                  min="0"
                  placeholder="e.g. 2000"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                />
              </div>
              <Button onClick={handleSaveBudget} disabled={savingBudget}>
                {savingBudget ? 'Saving...' : 'Save Budget Threshold'}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Actual TNPDCL Bill Reconciliation
              </CardTitle>
              <CardDescription>
                Record your official TNPDCL bi-monthly bill to track meter vs utility variance.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleReconcile} className="space-y-3">
                <div>
                  <Label htmlFor="actual-inr">Actual Utility Bill Paid (INR)</Label>
                  <Input
                    id="actual-inr"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={actualAmountInput}
                    onChange={(e) => setActualAmountInput(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="actual-units">Utility Billed Units (kWh, optional)</Label>
                  <Input
                    id="actual-units"
                    type="number"
                    step="0.1"
                    min="0"
                    value={actualUnitsInput}
                    onChange={(e) => setActualUnitsInput(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="reconcile-notes">Notes (optional)</Label>
                  <Input
                    id="reconcile-notes"
                    placeholder="e.g. TNPDCL receipt ref / meter reader round-off"
                    value={reconcileNotes}
                    onChange={(e) => setReconcileNotes(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={reconciling}>
                  {reconciling ? 'Recording...' : 'Record & Reconcile Bill'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Bi-Monthly Bills</CardTitle>
            </CardHeader>
            <CardContent>
              {bills.length === 0 ? (
                <p className="text-sm text-muted-foreground">No finalized cycle bills recorded yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Period</TableHead>
                      <TableHead className="text-right">Units</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bills.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell>{new Date(b.billingPeriod).toLocaleDateString('en-IN')}</TableCell>
                        <TableCell className="text-right">{Number(b.totalUsageKwh).toFixed(1)} kWh</TableCell>
                        <TableCell className="text-right">
                          {formatInrFromPaise(b.totalPaise ?? Math.round((b.totalAmount ?? 0) * 100))}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant={
                                b.status === 'PAID' || b.status === 'RECONCILED'
                                  ? 'default'
                                  : 'secondary'
                              }
                            >
                              {b.status}
                            </Badge>
                            {b.tariffVerificationStatus && (
                              <Badge
                                variant={
                                  b.tariffVerificationStatus === 'VERIFIED'
                                    ? 'outline'
                                    : 'destructive'
                                }
                                className="text-[10px]"
                              >
                                {b.tariffVerificationStatus === 'VERIFIED'
                                  ? 'VERIFIED'
                                  : 'PENDING REGULATORY'}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">e-Bill Prediction Snapshots</CardTitle>
            </CardHeader>
            <CardContent>
              {predictions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No stored prediction snapshots yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Predicted Units</TableHead>
                      <TableHead className="text-right">Predicted Bill</TableHead>
                      <TableHead>Model</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {predictions.slice(0, 10).map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>{new Date(p.createdAt).toLocaleDateString('en-IN')}</TableCell>
                        <TableCell className="text-right">{Number(p.predictedUsage).toFixed(1)} kWh</TableCell>
                        <TableCell className="text-right">
                          {formatInrFromPaise(p.predictedPaise ?? Math.round((p.predictedAmount ?? 0) * 100))}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{p.modelVersion}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
