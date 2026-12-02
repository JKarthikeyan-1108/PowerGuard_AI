import 'package:material_ui/material_ui.dart';
import '../../models/powerguard_models.dart';
import '../../services/firestore_service.dart';

/// Modules 5 & 7: ML-based Anomaly Alerts + Alert History & Status Workflow.
/// Explicitly frames alerts as potential anomalies requiring human investigation.
class AlertsScreen extends StatefulWidget {
  final AppUser user;
  final FirestoreService firestoreService;

  const AlertsScreen({
    super.key,
    required this.user,
    required this.firestoreService,
  });

  @override
  State<AlertsScreen> createState() => _AlertsScreenState();
}

class _AlertsScreenState extends State<AlertsScreen> {
  String _statusFilter = 'ALL';

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
          child: Row(
            children: ['ALL', 'OPEN', 'INVESTIGATING', 'RESOLVED'].map((status) {
              return Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: Text(status),
                  selected: _statusFilter == status,
                  onSelected: (_) => setState(() => _statusFilter = status),
                ),
              );
            }).toList(),
          ),
        ),
        Expanded(
          child: StreamBuilder<List<AnomalyAlert>>(
            stream: widget.firestoreService.streamAlerts(widget.user.id, widget.user.role),
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              final all = snapshot.data ?? const <AnomalyAlert>[];
              final filtered = _statusFilter == 'ALL'
                  ? all
                  : all.where((a) => a.status.toUpperCase() == _statusFilter).toList();

              if (filtered.isEmpty) {
                return const Center(child: Text('No anomaly alert records match the selected filter.'));
              }

              return ListView.builder(
                padding: const EdgeInsets.all(16),
                itemCount: filtered.length,
                itemBuilder: (context, idx) {
                  final alert = filtered[idx];
                  return Card(
                    margin: const EdgeInsets.only(bottom: 12),
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Text(
                                  alert.title,
                                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                                        fontWeight: FontWeight.w700,
                                      ),
                                ),
                              ),
                              Chip(label: Text('${alert.riskTier.label} · ${alert.status}')),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(alert.description),
                          const SizedBox(height: 6),
                          Text(
                            alert.investigationAdvisory,
                            style: Theme.of(context).textTheme.bodySmall?.copyWith(
                                  fontStyle: FontStyle.italic,
                                ),
                          ),
                          if (widget.user.role.isElevated) ...[
                            const SizedBox(height: 10),
                            Wrap(
                              spacing: 8,
                              children: [
                                OutlinedButton(
                                  onPressed: () => widget.firestoreService
                                      .updateAlertStatus(alert.id, 'INVESTIGATING'),
                                  child: const Text('Investigate'),
                                ),
                                FilledButton.tonal(
                                  onPressed: () => widget.firestoreService
                                      .updateAlertStatus(alert.id, 'RESOLVED'),
                                  child: const Text('Resolve'),
                                ),
                                TextButton(
                                  onPressed: () => widget.firestoreService
                                      .updateAlertStatus(alert.id, 'FALSE_POSITIVE'),
                                  child: const Text('False Positive'),
                                ),
                              ],
                            ),
                          ],
                        ],
                      ),
                    ),
                  );
                },
              );
            },
          ),
        ),
      ],
    );
  }
}
