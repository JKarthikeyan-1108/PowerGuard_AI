import 'package:material_ui/material_ui.dart';
import '../../models/powerguard_models.dart';
import '../../services/firestore_service.dart';
import '../../widgets/energy_charts.dart';

/// Module 4 & 8: Historical energy-consumption analytics and interactive `fl_chart` aggregation.
class AnalyticsScreen extends StatelessWidget {
  final AppUser user;
  final FirestoreService firestoreService;

  const AnalyticsScreen({
    super.key,
    required this.user,
    required this.firestoreService,
  });

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<List<MeterReading>>(
      stream: firestoreService.streamReadings(user.id, user.role),
      builder: (context, snapshot) {
        final readings = snapshot.data ?? const <MeterReading>[];
        final dailyKwh = <String, double>{};
        for (final r in readings) {
          final key =
              '${r.timestamp.month.toString().padLeft(2, '0')}/${r.timestamp.day.toString().padLeft(2, '0')}';
          final sliceKwh = r.power > 0 ? r.power / 1000.0 : 0.1;
          dailyKwh[key] = (dailyKwh[key] ?? 0.0) + sliceKwh;
        }

        final avgVoltage = readings.isEmpty
            ? 0.0
            : readings.fold<double>(0, (s, r) => s + r.voltage) / readings.length;
        final avgPf = readings.isEmpty
            ? 0.0
            : readings.fold<double>(0, (s, r) => s + r.powerFactor) / readings.length;

        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              'Historical Energy Analytics',
              style: Theme.of(context).textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Avg Supply Voltage', style: Theme.of(context).textTheme.bodySmall),
                          Text(
                            '${avgVoltage.toStringAsFixed(1)} V',
                            style: Theme.of(context).textTheme.titleLarge?.copyWith(
                                  fontWeight: FontWeight.w700,
                                ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Avg Power Factor', style: Theme.of(context).textTheme.bodySmall),
                          Text(
                            avgPf.toStringAsFixed(2),
                            style: Theme.of(context).textTheme.titleLarge?.copyWith(
                                  fontWeight: FontWeight.w700,
                                ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Daily Usage Summary (fl_chart)',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 12),
                    ConsumptionBarChart(dailyKwh: dailyKwh),
                  ],
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}
