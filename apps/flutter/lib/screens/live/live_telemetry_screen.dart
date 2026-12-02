import 'package:material_ui/material_ui.dart';
import '../../models/powerguard_models.dart';
import '../../services/firestore_service.dart';
import '../../widgets/energy_charts.dart';
import '../../widgets/provenance_badge.dart';

/// Module 3: Live voltage, current, power, frequency, power factor, and cumulative energy readings.
class LiveTelemetryScreen extends StatelessWidget {
  final AppUser user;
  final FirestoreService firestoreService;

  const LiveTelemetryScreen({
    super.key,
    required this.user,
    required this.firestoreService,
  });

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<List<MeterReading>>(
      stream: firestoreService.streamReadings(user.id, user.role),
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }
        final readings = snapshot.data ?? const <MeterReading>[];
        if (readings.isEmpty) {
          return const Center(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: Text(
                'No live ESP32 + PZEM-004T readings stored in Firestore yet.',
                textAlign: TextAlign.center,
              ),
            ),
          );
        }

        final latest = readings.first;
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Live Telemetry · ${latest.meterId}',
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                ),
                ProvenanceBadge(isSimulated: latest.isSimulated),
              ],
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [
                _MetricChip(label: 'Voltage', val: '${latest.voltage.toStringAsFixed(1)} V'),
                _MetricChip(label: 'Current', val: '${latest.current.toStringAsFixed(2)} A'),
                _MetricChip(label: 'Active Power', val: '${latest.power.toStringAsFixed(1)} W'),
                _MetricChip(label: 'Energy', val: '${latest.cumulativeEnergyKwh.toStringAsFixed(2)} kWh'),
                _MetricChip(label: 'Frequency', val: '${latest.frequency.toStringAsFixed(2)} Hz'),
                _MetricChip(label: 'Power Factor', val: latest.powerFactor.toStringAsFixed(2)),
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
                      'Real-Time Power Curve (kW)',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 10),
                    LivePowerLineChart(readings: readings.take(20).toList()),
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

class _MetricChip extends StatelessWidget {
  final String label;
  final String val;

  const _MetricChip({required this.label, required this.val});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 165,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: Theme.of(context).textTheme.labelSmall),
          const SizedBox(height: 4),
          Text(
            val,
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
          ),
        ],
      ),
    );
  }
}
