'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';

import {
  type DragEndEvent,
  KanbanBoard,
  KanbanCard,
  KanbanCards,
  KanbanHeader,
  KanbanProvider,
} from '@/components/kibo-ui/kanban';
import {
  EmptyState,
  ErrorState,
  KpiCard,
  LoadingState,
  PageHeader,
  StatusBadge,
} from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import api from '@/lib/api';

type IncidentColumnId = 'OPEN' | 'INVESTIGATING' | 'RESOLVED';

interface IncidentRecord {
  id: string;
  title: string;
  description?: string;
  priority: string;
  status: string;
  createdAt: string;
  comments?: Array<{
    id: string;
    content: string;
    createdAt: string;
    user?: { firstName?: string; lastName?: string };
  }>;
}

interface KanbanIncidentItem extends Record<string, unknown> {
  id: string;
  name: string;
  column: IncidentColumnId;
  incident: IncidentRecord;
}

const KANBAN_COLUMNS: Array<{
  id: IncidentColumnId;
  name: string;
  dotClass: string;
}> = [
  { id: 'OPEN', name: 'Open', dotClass: 'bg-blue-500' },
  { id: 'INVESTIGATING', name: 'Investigating', dotClass: 'bg-amber-500' },
  { id: 'RESOLVED', name: 'Resolved', dotClass: 'bg-emerald-500' },
];

function normalizeColumn(status: string): IncidentColumnId {
  const upper = (status || '').toUpperCase();
  if (upper === 'INVESTIGATING' || upper === 'IN_PROGRESS') {
    return 'INVESTIGATING';
  }
  if (upper === 'RESOLVED' || upper === 'CLOSED') {
    return 'RESOLVED';
  }
  return 'OPEN';
}

export default function IncidentsPage() {
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [selectedIncident, setSelectedIncident] =
    useState<IncidentRecord | null>(null);
  const [commentText, setCommentText] = useState('');
  const [savingComment, setSavingComment] = useState(false);

  const serverStatusRef = useRef<Record<string, IncidentColumnId>>({});

  const fetchIncidents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/incidents');
      const rows: IncidentRecord[] = Array.isArray(res.data?.data?.data)
        ? res.data.data.data
        : Array.isArray(res.data?.data)
          ? res.data.data
          : [];
      setIncidents(rows);
      const nextMap: Record<string, IncidentColumnId> = {};
      for (const row of rows) {
        nextMap[row.id] = normalizeColumn(row.status);
      }
      serverStatusRef.current = nextMap;
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchIncidents();
  }, [fetchIncidents]);

  const updateStatus = useCallback(
    async (id: string, status: IncidentColumnId) => {
      const previousStatus = serverStatusRef.current[id];
      setIncidents((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status } : item))
      );
      try {
        await api.patch(`/incidents/${id}`, { status });
        serverStatusRef.current[id] = status;
        toast.success(`Incident marked as ${status}`);
      } catch {
        if (previousStatus) {
          setIncidents((prev) =>
            prev.map((item) =>
              item.id === id ? { ...item, status: previousStatus } : item
            )
          );
        }
        toast.error('Failed to update incident status');
      }
    },
    []
  );

  const openDetails = async (incident: IncidentRecord) => {
    setSelectedIncident(incident);
    try {
      const res = await api.get(`/incidents/${incident.id}`);
      if (res.data?.data) {
        setSelectedIncident(res.data.data);
      }
    } catch {
      // Keep cached row details visible if single-item refresh fails
    }
  };

  const addComment = async () => {
    if (!selectedIncident || !commentText.trim()) return;
    setSavingComment(true);
    try {
      await api.post(`/incidents/${selectedIncident.id}/comments`, {
        content: commentText.trim(),
      });
      toast.success('Comment added');
      setCommentText('');
      const refreshed = await api.get(`/incidents/${selectedIncident.id}`);
      if (refreshed.data?.data) {
        setSelectedIncident(refreshed.data.data);
      }
    } catch {
      toast.error('Failed to add comment');
    } finally {
      setSavingComment(false);
    }
  };

  const kanbanData = useMemo<KanbanIncidentItem[]>(
    () =>
      incidents.map((incident) => ({
        id: incident.id,
        name: incident.title,
        column: normalizeColumn(incident.status),
        incident,
      })),
    [incidents]
  );

  const handleKanbanDataChange = (nextItems: KanbanIncidentItem[]) => {
    const orderMap = new Map(nextItems.map((item, index) => [item.id, index]));
    const statusMap = new Map(nextItems.map((item) => [item.id, item.column]));

    setIncidents((prev) =>
      [...prev]
        .sort(
          (a, b) =>
            (orderMap.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
            (orderMap.get(b.id) ?? Number.MAX_SAFE_INTEGER)
        )
        .map((item) => ({
          ...item,
          status: statusMap.get(item.id) ?? item.status,
        }))
    );
  };

  const handleKanbanDragEnd = (event: DragEndEvent) => {
    const activeId = String(event.active.id);
    const current = incidents.find((item) => item.id === activeId);
    if (!current) return;

    const targetColumn = normalizeColumn(current.status);
    const originalColumn = serverStatusRef.current[activeId];
    if (originalColumn && originalColumn !== targetColumn) {
      updateStatus(activeId, targetColumn);
    }
  };

  const counts = useMemo(() => {
    const open = incidents.filter(
      (i) => normalizeColumn(i.status) === 'OPEN'
    ).length;
    const investigating = incidents.filter(
      (i) => normalizeColumn(i.status) === 'INVESTIGATING'
    ).length;
    const resolved = incidents.filter(
      (i) => normalizeColumn(i.status) === 'RESOLVED'
    ).length;
    const critical = incidents.filter(
      (i) => (i.priority || '').toUpperCase() === 'CRITICAL'
    ).length;
    return { open, investigating, resolved, critical };
  }, [incidents]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Incident"
        accent="Management"
        description="Track, triage, and resolve escalated grid alerts across Open, Investigating, and Resolved stages."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={fetchIncidents}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Open Incidents"
          value={counts.open}
          numericValue={counts.open}
          icon={AlertTriangle}
          iconColor="text-blue-500"
          iconBg="bg-blue-500/10"
          subtitle="Awaiting initial triage"
          delay={0}
        />
        <KpiCard
          title="Investigating"
          value={counts.investigating}
          numericValue={counts.investigating}
          icon={Clock}
          iconColor="text-amber-500"
          iconBg="bg-amber-500/10"
          subtitle="Assigned to ops engineer"
          delay={1}
        />
        <KpiCard
          title="Resolved"
          value={counts.resolved}
          numericValue={counts.resolved}
          icon={CheckCircle2}
          iconColor="text-emerald-500"
          iconBg="bg-emerald-500/10"
          subtitle="Mitigated or closed"
          delay={2}
        />
        <KpiCard
          title="Critical Priority"
          value={counts.critical}
          numericValue={counts.critical}
          icon={Flame}
          iconColor="text-destructive"
          iconBg="bg-destructive/10"
          subtitle="Immediate escalation"
          delay={3}
        />
      </div>

      {error ? (
        <ErrorState
          compact
          title="Unable to load grid incidents"
          error={error}
          onRetry={fetchIncidents}
        />
      ) : null}

      {loading ? (
        <LoadingState variant="cards" count={3} label="Loading incident board" />
      ) : incidents.length === 0 ? (
        <EmptyState
          title="No active grid incidents"
          description="Escalated theft alerts and outage incidents will appear on this Kanban board."
        />
      ) : (
        <KanbanProvider
          columns={KANBAN_COLUMNS}
          data={kanbanData}
          onDataChange={handleKanbanDataChange}
          onDragEnd={handleKanbanDragEnd}
          className="grid-flow-row grid-cols-1 lg:grid-flow-col lg:auto-cols-fr gap-4"
        >
          {(column) => {
            const colCount = kanbanData.filter(
              (item) => item.column === column.id
            ).length;
            return (
              <KanbanBoard
                id={column.id}
                key={column.id}
                className="min-h-[340px] bg-card/60"
              >
                <KanbanHeader className="flex items-center justify-between px-3 py-2.5 bg-muted/40">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${column.dotClass}`}
                    />
                    <span>{column.name}</span>
                  </div>
                  <Badge variant="secondary" className="text-[11px] font-mono">
                    {colCount}
                  </Badge>
                </KanbanHeader>
                <KanbanCards id={column.id} className="max-h-[540px]">
                  {(item: KanbanIncidentItem) => {
                    const inc = item.incident;
                    const normalized = normalizeColumn(inc.status);
                    return (
                      <KanbanCard
                        key={item.id}
                        id={item.id}
                        name={item.name}
                        column={item.column}
                        incident={inc}
                        className="bg-background border-border/70 hover:border-primary/40 transition-colors"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold leading-snug text-foreground">
                              {inc.title}
                            </p>
                            <StatusBadge
                              status={inc.priority || 'MEDIUM'}
                              size="sm"
                            />
                          </div>

                          {inc.description ? (
                            <p className="text-xs text-muted-foreground line-clamp-2">
                              {inc.description}
                            </p>
                          ) : null}

                          <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/40">
                            <span>
                              {new Date(inc.createdAt).toLocaleDateString()}
                            </span>
                            {inc.comments?.length ? (
                              <span className="inline-flex items-center gap-1">
                                <MessageSquare className="h-3 w-3" />
                                {inc.comments.length}
                              </span>
                            ) : null}
                          </div>

                          <div
                            className="flex items-center justify-end gap-1.5 pt-1"
                            onPointerDown={(event) => event.stopPropagation()}
                          >
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-xs gap-1"
                              onClick={() => openDetails(inc)}
                            >
                              <Eye className="h-3 w-3" /> Details
                            </Button>
                            {normalized !== 'RESOLVED' ? (
                              <Button
                                type="button"
                                variant="default"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                onClick={() => updateStatus(inc.id, 'RESOLVED')}
                              >
                                Resolve
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      </KanbanCard>
                    );
                  }}
                </KanbanCards>
              </KanbanBoard>
            );
          }}
        </KanbanProvider>
      )}

      <Dialog
        open={Boolean(selectedIncident)}
        onOpenChange={(open) => !open && setSelectedIncident(null)}
      >
        <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Incident: {selectedIncident?.title}</DialogTitle>
          </DialogHeader>
          {selectedIncident ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-muted-foreground mb-1">
                    Status
                  </div>
                  <StatusBadge status={selectedIncident.status} size="md" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-muted-foreground mb-1">
                    Priority
                  </div>
                  <StatusBadge
                    status={selectedIncident.priority || 'MEDIUM'}
                    size="md"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-muted-foreground mb-1">
                  Description
                </div>
                <div className="text-sm bg-muted/30 p-3 rounded-md">
                  {selectedIncident.description || 'No description provided.'}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-muted-foreground mb-2">
                  Timeline &amp; Comments
                </div>
                <div className="space-y-3">
                  {selectedIncident.comments?.map((c) => (
                    <div key={c.id} className="bg-muted/30 p-3 rounded-md text-sm">
                      <div className="font-semibold text-xs text-primary mb-1">
                        {c.user?.firstName} {c.user?.lastName} -{' '}
                        {new Date(c.createdAt).toLocaleString()}
                      </div>
                      <div>{c.content}</div>
                    </div>
                  ))}
                  {!selectedIncident.comments?.length ? (
                    <div className="text-xs text-muted-foreground italic">
                      No comments yet.
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 flex gap-2">
                  <Input
                    placeholder="Add a comment..."
                    value={commentText}
                    onChange={(event) => setCommentText(event.target.value)}
                  />
                  <Button
                    type="button"
                    disabled={savingComment}
                    onClick={addComment}
                  >
                    Post
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
