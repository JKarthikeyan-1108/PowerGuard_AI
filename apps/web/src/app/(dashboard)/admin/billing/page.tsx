'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { INITIAL_TNPDCL_SLABS, formatInrFromPaise } from '@/lib/tnpdclTariff';
import {
  TariffAuditLogItem,
  buildRateTextMap,
  formatRatePaiseToInrString,
  getSlabRateKey,
  normalizeSupabaseTariffsResponse,
  parseInrRateInput,
  resolveApprovalPayload,
} from '@/lib/billingAdminHelpers';
import { createSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { TariffSlabConfigDto, TariffVersionDto } from '@/types';
import api from '@/lib/api';
import { toast } from 'sonner';
import { CheckCircle2, History, Loader2, Play, Plus, ShieldAlert } from 'lucide-react';

function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const data = (err as { response?: { data?: { message?: unknown; error?: unknown } } }).response?.data;
    if (typeof data?.message === 'string' && data.message) return data.message;
    if (typeof data?.error === 'string' && data.error) return data.error;
  }
  return err instanceof Error && err.message ? err.message : fallback;
}

export default function AdminBillingPage() {
  const [versions, setVersions] = useState<TariffVersionDto[]>([]);
  const [auditLogs, setAuditLogs] = useState<TariffAuditLogItem[]>([]);
  const [backendMode, setBackendMode] = useState<'express' | 'supabase'>('express');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  // New version form state (immutable versioning — never edits approved rows in place)
  const [name, setName] = useState('TNPDCL LT-IA Domestic Bi-Monthly (Revised)');
  const [effectiveFrom, setEffectiveFrom] = useState('2026-07-01');
  const [lowBranchFreeUnits, setLowBranchFreeUnits] = useState('200');
  const [highBranchFreeUnits, setHighBranchFreeUnits] = useState('100');
  const [fixedChargeInr, setFixedChargeInr] = useState('0');
  const [taxPercent, setTaxPercent] = useState('0');
  const [regulatoryOrderRef, setRegulatoryOrderRef] = useState('');
  const [notes, setNotes] = useState('');
  const [slabs, setSlabs] = useState<TariffSlabConfigDto[]>(INITIAL_TNPDCL_SLABS);
  const [rateTextMap, setRateTextMap] = useState<Record<string, string>>(() =>
    buildRateTextMap(INITIAL_TNPDCL_SLABS)
  );
  const [creating, setCreating] = useState(false);

  // Approval state per version id
  const [orderRefMap, setOrderRefMap] = useState<Record<string, string>>({});
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const loadAdminTariffData = useCallback(async () => {
    setLoading(true);
    try {
      const [verRes, auditRes] = await Promise.all([
        api.get('/billing/tariffs/versions'),
        api.get('/billing/tariffs/audit').catch(() => ({ data: { data: [] } })),
      ]);
      setVersions((verRes.data.data || []) as TariffVersionDto[]);
      setAuditLogs((auditRes.data?.data || []) as TariffAuditLogItem[]);
      setBackendMode('express');
    } catch (expressErr: unknown) {
      let loadedSupabase = false;
      if (typeof window !== 'undefined' && isSupabaseConfigured()) {
        try {
          const supabase = createSupabaseBrowserClient();
          const { data: sessionData } = await supabase.auth.getSession();
          const token = sessionData.session?.access_token;
          if (token) {
            const res = await api.get('/integration/supabase/tariffs', {
              headers: { Authorization: `Bearer ${token}` },
            });
            const normalized = normalizeSupabaseTariffsResponse(res.data?.data ?? res.data);
            setVersions(normalized.versions);
            setAuditLogs(normalized.auditLogs);
            setBackendMode('supabase');
            loadedSupabase = true;
          }
        } catch (sbErr: unknown) {
          toast.error(extractApiErrorMessage(sbErr, 'Failed to load Supabase tariff schedules.'));
          loadedSupabase = true;
        }
      }
      if (!loadedSupabase) {
        toast.error(extractApiErrorMessage(expressErr, 'Failed to fetch TNPDCL tariff versions.'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminTariffData();
  }, [loadAdminTariffData]);

  const handleGenerateBills = async () => {
    if (backendMode === 'supabase') {
      toast.info('Supabase IoT cycles compute dynamically per device and reconcile via Consumer Billing.');
      return;
    }
    setGenerating(true);
    try {
      const now = new Date();
      const res = await api.post('/billing/generate', {
        month: now.getUTCMonth() + 1,
        year: now.getUTCFullYear(),
      });
      toast.success(`Generated ${res.data.data.generated} TNPDCL bi-monthly bills.`);
    } catch {
      toast.error('Failed to run billing cycle');
    } finally {
      setGenerating(false);
    }
  };

  const handleSlabRateTextChange = (index: number, rawText: string) => {
    const targetSlab = slabs[index];
    if (!targetSlab) return;
    const key = getSlabRateKey(targetSlab);
    const parsed = parseInrRateInput(rawText);
    if (!parsed.acceptText) return;

    setRateTextMap((prev) => ({ ...prev, [key]: rawText }));
    if (parsed.hasValidNumber) {
      setSlabs((prev) =>
        prev.map((s, idx) =>
          idx === index
            ? { ...s, ratePaise: parsed.ratePaise, isFreeSlab: parsed.isFreeSlab }
            : s
        )
      );
    }
  };

  const handleSlabRateBlur = (index: number) => {
    const targetSlab = slabs[index];
    if (!targetSlab) return;
    const key = getSlabRateKey(targetSlab);
    setRateTextMap((prev) => ({
      ...prev,
      [key]: formatRatePaiseToInrString(targetSlab.ratePaise),
    }));
  };

  const handleCreateVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDate = new Date(effectiveFrom);
    if (Number.isNaN(parsedDate.getTime())) {
      toast.error('Enter a valid effective date.');
      return;
    }

    const lowFree = Number(lowBranchFreeUnits);
    const highFree = Number(highBranchFreeUnits);
    const fixedInr = Number(fixedChargeInr || 0);
    const dutyPct = Number(taxPercent || 0);
    if (
      !Number.isFinite(lowFree) ||
      lowFree < 0 ||
      !Number.isFinite(highFree) ||
      highFree < 0 ||
      !Number.isFinite(fixedInr) ||
      fixedInr < 0 ||
      !Number.isFinite(dutyPct) ||
      dutyPct < 0
    ) {
      toast.error('Free units, fixed charge, and duty must be valid non-negative numbers.');
      return;
    }

    const hasInvalidSlabRate = slabs.some((s) => {
      const raw = rateTextMap[getSlabRateKey(s)];
      return raw !== undefined && !parseInrRateInput(raw).hasValidNumber;
    });
    if (hasInvalidSlabRate) {
      toast.error('Enter a valid decimal INR rate for every slab before creating a draft.');
      return;
    }

    setCreating(true);
    try {
      const payload = {
        name: name.trim(),
        effectiveFrom: parsedDate.toISOString(),
        lowBranchMaxUnits: 500,
        lowBranchFreeUnits: lowFree,
        highBranchFreeUnits: highFree,
        fixedChargePaise: Math.round(fixedInr * 100),
        taxRateBps: Math.round(dutyPct * 100),
        regulatoryOrderRef: regulatoryOrderRef.trim() || null,
        notes: notes.trim() || null,
        verificationStatus: regulatoryOrderRef.trim()
          ? 'VERIFIED'
          : 'PENDING_REGULATORY_VERIFICATION',
        slabs,
      };
      const endpoint =
        backendMode === 'supabase'
          ? '/integration/supabase/tariffs/draft'
          : '/billing/tariffs/versions';
      await api.post(endpoint, payload);
      toast.success('Created immutable draft tariff version.');
      await loadAdminTariffData();
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, 'Failed to create tariff version'));
    } finally {
      setCreating(false);
    }
  };

  const handleApproveVersion = async (version: TariffVersionDto) => {
    setApprovingId(version.id);
    try {
      const approvalPayload = resolveApprovalPayload(version, orderRefMap[version.id]);
      const endpoint =
        backendMode === 'supabase'
          ? `/integration/supabase/tariffs/${version.id}/approve`
          : `/billing/tariffs/versions/${version.id}/approve`;
      await api.post(endpoint, approvalPayload);
      toast.success(`Approved ${version.code} (previous versions preserved immutably).`);
      await loadAdminTariffData();
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, 'Failed to approve tariff version'));
    } finally {
      setApprovingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[50vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-10">
      <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">TNPDCL Tariff Administration</h1>
          <p className="text-muted-foreground mt-1">
            Configure immutable LT-IA Domestic slab versions, free-unit eligibility, effective dates, and regulatory audit approvals.
          </p>
        </div>
        <Button onClick={handleGenerateBills} disabled={generating} className="gap-2">
          {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          Run Bi-Monthly Billing Cycle
        </Button>
      </div>

      <Tabs defaultValue="versions" className="space-y-4">
        <TabsList>
          <TabsTrigger value="versions">Tariff Versions ({versions.length})</TabsTrigger>
          <TabsTrigger value="create">Create Immutable Revision</TabsTrigger>
          <TabsTrigger value="audit">Change & Regulatory Audit ({auditLogs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="versions" className="space-y-4">
          {versions.map((v) => (
            <Card key={v.id}>
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle className="text-lg">{v.code} · {v.name}</CardTitle>
                      <Badge variant={v.status === 'APPROVED' ? 'default' : 'secondary'}>
                        {v.status}
                      </Badge>
                      <Badge
                        variant={
                          v.verificationStatus === 'VERIFIED' ? 'default' : 'destructive'
                        }
                      >
                        {v.verificationStatus.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <CardDescription className="mt-1">
                      Effective: {new Date(v.effectiveFrom).toLocaleDateString('en-IN')} ·{' '}
                      Branch Free Units: ≤{v.lowBranchMaxUnits}: {v.lowBranchFreeUnits} free | &gt;{v.lowBranchMaxUnits}: {v.highBranchFreeUnits} free ·{' '}
                      Fixed Charge: {formatInrFromPaise(v.fixedChargePaise)} · Duty: {(v.taxRateBps / 100).toFixed(2)}%
                    </CardDescription>
                  </div>

                  {v.status === 'DRAFT' && (
                    <div className="flex items-center gap-2">
                      <Input
                        className="w-56 h-8 text-xs"
                        placeholder="TNERC Order Ref (optional)"
                        value={orderRefMap[v.id] || ''}
                        onChange={(e) =>
                          setOrderRefMap((prev) => ({ ...prev, [v.id]: e.target.value }))
                        }
                      />
                      <Button
                        size="sm"
                        disabled={approvingId === v.id}
                        onClick={() => handleApproveVersion(v)}
                      >
                        {approvingId === v.id ? 'Approving...' : 'Approve Version'}
                      </Button>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {v.regulatoryOrderRef && (
                  <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                    {v.verificationStatus === 'VERIFIED' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                    )}
                    Regulatory Ref: <strong className="text-foreground">{v.regulatoryOrderRef}</strong>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(['LOW_UPTO_500', 'HIGH_ABOVE_500'] as const).map((branch) => (
                    <div key={`${v.id}-${branch}`} className="border rounded-md p-3">
                      <div className="text-xs font-semibold mb-2">
                        {branch === 'LOW_UPTO_500'
                          ? `Branch A: Cycle <= ${v.lowBranchMaxUnits} units (${v.lowBranchFreeUnits} free)`
                          : `Branch B: Cycle > ${v.lowBranchMaxUnits} units (${v.highBranchFreeUnits} free)`}
                      </div>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Range</TableHead>
                            <TableHead className="text-right">Rate / Unit</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {v.slabs
                            .filter((s) => s.branch === branch)
                            .sort((a, b) => a.sortOrder - b.sortOrder)
                            .map((s) => (
                              <TableRow key={`${v.id}-${branch}-${s.sortOrder}`}>
                                <TableCell className="text-xs">
                                  {s.toUnit === null ? `Above ${s.fromUnit - 1}` : `${s.fromUnit}–${s.toUnit}`}
                                </TableCell>
                                <TableCell className="text-right text-xs font-medium">
                                  {s.isFreeSlab ? 'Free (₹0.00)' : formatInrFromPaise(s.ratePaise)}
                                </TableCell>
                              </TableRow>
                            ))}
                        </TableBody>
                      </Table>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="create">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Plus className="h-4 w-4 text-primary" /> New Immutable Tariff Revision (Draft)
              </CardTitle>
              <CardDescription>
                Historical versions are never overwritten; revisions create a new numbered version requiring approval.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateVersion} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label htmlFor="ver-name">Schedule Name</Label>
                    <Input id="ver-name" value={name} onChange={(e) => setName(e.target.value)} required />
                  </div>
                  <div>
                    <Label htmlFor="ver-date">Effective From</Label>
                    <Input
                      id="ver-date"
                      type="date"
                      value={effectiveFrom}
                      onChange={(e) => setEffectiveFrom(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="ver-ref">TNERC Order Reference</Label>
                    <Input
                      id="ver-ref"
                      placeholder="e.g. TNERC Order No. ... (2026)"
                      value={regulatoryOrderRef}
                      onChange={(e) => setRegulatoryOrderRef(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="low-free">Free Units (Cycle ≤ 500)</Label>
                    <Input
                      id="low-free"
                      type="number"
                      min="0"
                      value={lowBranchFreeUnits}
                      onChange={(e) => setLowBranchFreeUnits(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="high-free">Free Units (Cycle &gt; 500)</Label>
                    <Input
                      id="high-free"
                      type="number"
                      min="0"
                      value={highBranchFreeUnits}
                      onChange={(e) => setHighBranchFreeUnits(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label htmlFor="fixed-inr">Fixed Charge (₹)</Label>
                      <Input
                        id="fixed-inr"
                        type="number"
                        step="0.01"
                        min="0"
                        value={fixedChargeInr}
                        onChange={(e) => setFixedChargeInr(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label htmlFor="tax-pct">Duty (%)</Label>
                      <Input
                        id="tax-pct"
                        type="number"
                        step="0.1"
                        min="0"
                        value={taxPercent}
                        onChange={(e) => setTaxPercent(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <Label htmlFor="ver-notes">Revision / Audit Notes</Label>
                  <Input
                    id="ver-notes"
                    placeholder="Reason for tariff / subsidy update"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>

                <div className="border rounded-md p-3">
                  <div className="text-xs font-semibold mb-2">Configurable Slab Payable Rates (INR/unit)</div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Branch</TableHead>
                        <TableHead>Range</TableHead>
                        <TableHead className="text-right">Rate (INR)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {slabs.map((slab, idx) => {
                        const rateKey = getSlabRateKey(slab);
                        return (
                          <TableRow key={`edit-slab-${slab.branch}-${slab.sortOrder}`}>
                            <TableCell className="text-xs">{slab.branch}</TableCell>
                            <TableCell className="text-xs">
                              {slab.toUnit === null ? `Above ${slab.fromUnit - 1}` : `${slab.fromUnit}–${slab.toUnit}`}
                            </TableCell>
                            <TableCell className="text-right">
                              <Input
                                type="text"
                                inputMode="decimal"
                                className="w-28 ml-auto h-8 text-right"
                                value={rateTextMap[rateKey] ?? formatRatePaiseToInrString(slab.ratePaise)}
                                onChange={(e) => handleSlabRateTextChange(idx, e.target.value)}
                                onBlur={() => handleSlabRateBlur(idx)}
                              />
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                <Button type="submit" disabled={creating}>
                  {creating ? 'Creating Draft...' : 'Create Draft Tariff Version'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <History className="h-4 w-4 text-primary" /> Immutable Tariff & Subsidy Audit Trail
              </CardTitle>
            </CardHeader>
            <CardContent>
              {auditLogs.length === 0 ? (
                <p className="text-sm text-muted-foreground">No tariff audit events recorded yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Version</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Regulatory Ref</TableHead>
                      <TableHead>Summary</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs">
                          {new Date(log.createdAt).toLocaleString('en-IN')}
                        </TableCell>
                        <TableCell className="text-xs font-medium">
                          {log.tariffVersion?.code || log.tariffVersionId}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{log.action}</Badge>
                        </TableCell>
                        <TableCell className="text-xs">{log.regulatoryRef || '—'}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{log.summary}</TableCell>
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
