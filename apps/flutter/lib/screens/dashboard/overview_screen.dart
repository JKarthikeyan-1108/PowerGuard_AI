import 'package:material_ui/material_ui.dart';
import '../../models/powerguard_models.dart';
import '../../services/firestore_service.dart';
import '../../widgets/energy_charts.dart';
import '../../widgets/provenance_badge.dart';

/// Module 2: Energy Monitoring Dashboard displaying real-time Firestore KPIs,
/// provenance indicators, and an embedded `fl_chart` power summary.
class OverviewScreen extends StatelessWidget {
  final AppUser user;
  final FirestoreService firestoreService;

  const OverviewScreen({
    super.key,
    required this.user,
    required this.firestoreService,
  });

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<List<SmartMeter>>(
      stream: firestoreService.streamMeters(user.id, user.role),
      builder: (context, meterSnap) {
        final meters = meterSnap.data ?? const <SmartMeter>[];
        final totalKwh = meters.fold<double>(0, (s, m) => s + m.cumulativeEnergyKwh);
        final avgRate = meters.isNotEmpty ? meters.first.baseTariffRate : 7.5;
        final estimatedCost = totalKwh * avgRate;

        return StreamBuilder<List<AnomalyAlert>>(
          stream: firestoreService.streamAlerts(user.id, user.role),
          builder: (context, alertSnap) {
            final alerts = alertSnap.data ?? const <AnomalyAlert>[];
            final openCount = alerts
                .where((a) => a.status == 'OPEN' || a.status == 'INVESTIGATING')
                .length;

            return StreamBuilder<List<MeterReading>>(
              stream: firestoreService.streamReadings(user.id, user.role),
              builder: (context, readingSnap) {
                final readings = readingSnap.data ?? const <MeterReading>[];
                final latestSimulated =
                    readings.isNotEmpty ? readings.first.isSimulated : false;

                return ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Welcome, ${user.fullName}',
                                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                                      fontWeight: FontWeight.w700,
                                    ),
                              ),
                              Text(
                                '${user.role.displayLabel} · Project powerguard-3ef68',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                            ],
                          ),
                        ),
                        ProvenanceBadge(isSimulated: latestSimulated),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Wrap(
                      spacing: 12,
                      runSpacing: 12,
                      children: [
                        _KpiTile(
                          title: 'Linked Meters',
                          value: '${meters.length}',
                          icon: Icons.electric_meter_outlined,
                        ),
                        _KpiTile(
                          title: 'Cumulative Energy',
                          value: '${totalKwh.toStringAsFixed(1)} kWh',
                          icon: Icons.bolt_outlined,
                        ),
                        _KpiTile(
                          title: 'Estimated Bill',
                          value: 'INR ${estimatedCost.toStringAsFixed(0)}',
                          icon: Icons.receipt_long_outlined,
                        ),
                        _KpiTile(
                          title: 'Open Anomaly Alerts',
                          value: '$openCount',
                          icon: Icons.warning_amber_rounded,
                        ),
                      ],
                    ),
                    const SizedBox(height: 20),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Recent Active Power Trajectory (kW)',
                              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                                    fontWeight: FontWeight.w600,
                                  ),
                            ),
                            const SizedBox(height: 12),
                            LivePowerLineChart(readings: readings.take(16).toList()),
                          ],
                        ),
                      ),
                    ),
                  ],
                );
              },
            );
          },
        );
      },
    );
  }
}

class _KpiTile extends StatelessWidget {
  final String title;
  final String value;
  final IconData icon;

  const _KpiTile({
    required this.title,
    required this.value,
    required this.icon,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 210,
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, color: Theme.of(context).colorScheme.primary),
              const SizedBox(height: 8),
              Text(title, style: Theme.of(context).textTheme.bodySmall),
              const SizedBox(height: 4),
              Text(
                value,
                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
