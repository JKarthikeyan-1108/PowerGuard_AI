import 'package:fl_chart/fl_chart.dart';
import 'package:material_ui/material_ui.dart';
import '../models/powerguard_models.dart';

/// Interactive time-series LineChart built with `fl_chart` for live power (kW)
/// or voltage (V) curves.
class LivePowerLineChart extends StatelessWidget {
  final List<MeterReading> readings;

  const LivePowerLineChart({super.key, required this.readings});

  @override
  Widget build(BuildContext context) {
    if (readings.isEmpty) {
      return const SizedBox(
        height: 220,
        child: Center(child: Text('Waiting for Firestore meter readings...')),
      );
    }

    final ordered = readings.reversed.toList();
    final spots = <FlSpot>[];
    for (var i = 0; i < ordered.length; i++) {
      spots.add(FlSpot(i.toDouble(), ordered[i].power / 1000.0));
    }

    final cs = Theme.of(context).colorScheme;
    return SizedBox(
      height: 230,
      child: LineChart(
        LineChartData(
          gridData: FlGridData(
            show: true,
            drawVerticalLine: false,
            getDrawingHorizontalLine: (_) => FlLine(
              color: cs.outlineVariant,
              strokeWidth: 1,
            ),
          ),
          titlesData: FlTitlesData(
            topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            leftTitles: AxisTitles(
              sideTitles: SideTitles(
                showTitles: true,
                reservedSize: 44,
                getTitlesWidget: (value, meta) => SideTitleWidget(
                  meta: meta,
                  space: 6,
                  child: Text(
                    '${value.toStringAsFixed(1)}kW',
                    style: Theme.of(context).textTheme.labelSmall,
                  ),
                ),
              ),
            ),
            bottomTitles: AxisTitles(
              sideTitles: SideTitles(
                showTitles: true,
                interval: ordered.length > 6 ? (ordered.length / 4).ceilToDouble() : 1,
                getTitlesWidget: (value, meta) {
                  final idx = value.toInt();
                  if (idx < 0 || idx >= ordered.length) {
                    return const SizedBox.shrink();
                  }
                  final t = ordered[idx].timestamp;
                  final label =
                      '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
                  return SideTitleWidget(
                    meta: meta,
                    space: 6,
                    child: Text(label, style: Theme.of(context).textTheme.labelSmall),
                  );
                },
              ),
            ),
          ),
          borderData: FlBorderData(
            show: true,
            border: Border.all(color: cs.outlineVariant),
          ),
          lineTouchData: LineTouchData(
            touchTooltipData: LineTouchTooltipData(
              getTooltipColor: (_) => cs.inverseSurface,
            ),
          ),
          lineBarsData: [
            LineChartBarData(
              spots: spots,
              isCurved: true,
              color: const Color(0xFF0EA5E9),
              barWidth: 3,
              dotData: FlDotData(show: spots.length <= 15),
              belowBarData: BarAreaData(
                show: true,
                color: const Color(0xFF0EA5E9).withAlpha(42),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Interactive BarChart displaying daily consumption aggregates in kWh.
class ConsumptionBarChart extends StatelessWidget {
  final Map<String, double> dailyKwh;

  const ConsumptionBarChart({super.key, required this.dailyKwh});

  @override
  Widget build(BuildContext context) {
    if (dailyKwh.isEmpty) {
      return const SizedBox(
        height: 220,
        child: Center(child: Text('No historical daily aggregates available yet.')),
      );
    }

    final entries = dailyKwh.entries.toList();
    final cs = Theme.of(context).colorScheme;
    final groups = <BarChartGroupData>[];
    for (var i = 0; i < entries.length; i++) {
      groups.add(
        BarChartGroupData(
          x: i,
          barRods: [
            BarChartRodData(
              toY: entries[i].value,
              width: 18,
              borderRadius: const BorderRadius.vertical(top: Radius.circular(6)),
              color: const Color(0xFFF97316),
            ),
          ],
        ),
      );
    }

    return SizedBox(
      height: 230,
      child: BarChart(
        BarChartData(
          gridData: FlGridData(
            show: true,
            drawVerticalLine: false,
            getDrawingHorizontalLine: (_) => FlLine(
              color: cs.outlineVariant,
              strokeWidth: 1,
            ),
          ),
          titlesData: FlTitlesData(
            topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            leftTitles: AxisTitles(
              sideTitles: SideTitles(
                showTitles: true,
                reservedSize: 44,
                getTitlesWidget: (value, meta) => SideTitleWidget(
                  meta: meta,
                  space: 6,
                  child: Text(
                    value.toStringAsFixed(1),
                    style: Theme.of(context).textTheme.labelSmall,
                  ),
                ),
              ),
            ),
            bottomTitles: AxisTitles(
              sideTitles: SideTitles(
                showTitles: true,
                getTitlesWidget: (value, meta) {
                  final idx = value.toInt();
                  if (idx < 0 || idx >= entries.length) {
                    return const SizedBox.shrink();
                  }
                  return SideTitleWidget(
                    meta: meta,
                    space: 6,
                    child: Text(
                      entries[idx].key,
                      style: Theme.of(context).textTheme.labelSmall,
                    ),
                  );
                },
              ),
            ),
          ),
          borderData: FlBorderData(
            show: true,
            border: Border.all(color: cs.outlineVariant),
          ),
          barGroups: groups,
        ),
      ),
    );
  }
}
