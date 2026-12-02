import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:powerguard_flutter/models/powerguard_models.dart';
import 'package:powerguard_flutter/services/auth_service.dart';
import 'package:powerguard_flutter/widgets/energy_charts.dart';
import 'package:powerguard_flutter/widgets/provenance_badge.dart';

void main() {
  group('AnomalyRiskTier classification', () {
    test('matches Isolation Forest metadata thresholds', () {
      expect(AnomalyRiskTier.fromIsolationForestScore(0.05), AnomalyRiskTier.normal);
      expect(AnomalyRiskTier.fromIsolationForestScore(0.01), AnomalyRiskTier.suspicious);
      expect(AnomalyRiskTier.fromIsolationForestScore(-0.05), AnomalyRiskTier.suspicious);
      expect(AnomalyRiskTier.fromIsolationForestScore(-0.09), AnomalyRiskTier.highRisk);
    });
  });

  group('PowerGuardRole and E.164 normalization', () {
    test('normalizes roles accurately', () {
      expect(PowerGuardRole.fromString('UTILITY_OPERATOR'), PowerGuardRole.utilityOperator);
      expect(PowerGuardRole.fromString('UTILITY_OFFICER'), PowerGuardRole.utilityOperator);
      expect(PowerGuardRole.fromString('ADMIN'), PowerGuardRole.admin);
      expect(PowerGuardRole.fromString(null), PowerGuardRole.consumer);
    });

    test('formats phone numbers to E.164', () {
      expect(AuthService.formatE164('9876543210'), '+919876543210');
      expect(AuthService.formatE164('+1 (415) 555-0100'), '+14155550100');
    });
  });

  group('Models and non-accusatory framing', () {
    test('maps reading and alert payloads cleanly', () {
      final reading = MeterReading.fromMap('rdg-1', {
        'meterId': 'MTR-001',
        'voltage': 230.5,
        'current': 5.2,
        'power': 1180.0,
        'powerFactor': 0.96,
        'frequency': 50.0,
        'dataSource': 'SIMULATOR_NORMAL',
        'timestamp': '2026-12-02T10:00:00Z',
      });
      expect(reading.isSimulated, isTrue);
      expect(reading.voltage, 230.5);

      final alert = AnomalyAlert.fromMap('alt-1', {
        'meterId': 'MTR-001',
        'anomalyScore': -0.11,
        'status': 'OPEN',
        'severity': 'HIGH',
      });
      expect(alert.riskTier, AnomalyRiskTier.highRisk);
      expect(alert.investigationAdvisory, contains('inspection'));
    });
  });

  group('Flutter widgets and fl_chart rendering', () {
    testWidgets('renders ProvenanceBadge and fl_chart widgets', (tester) async {
      final sampleReadings = [
        MeterReading(
          id: '1',
          meterId: 'MTR-1',
          consumerId: 'u1',
          voltage: 230,
          current: 4,
          power: 920,
          cumulativeEnergyKwh: 120,
          frequency: 50,
          powerFactor: 0.98,
          dataSource: 'ESP32_PZEM004T',
          isSimulated: false,
          validationStatus: 'VALID',
          timestamp: DateTime.utc(2026, 12, 2, 10, 0),
        ),
        MeterReading(
          id: '2',
          meterId: 'MTR-1',
          consumerId: 'u1',
          voltage: 229,
          current: 5,
          power: 1140,
          cumulativeEnergyKwh: 121,
          frequency: 50,
          powerFactor: 0.97,
          dataSource: 'ESP32_PZEM004T',
          isSimulated: false,
          validationStatus: 'VALID',
          timestamp: DateTime.utc(2026, 12, 2, 11, 0),
        ),
      ];

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: Column(
                children: [
                  const ProvenanceBadge(isSimulated: false),
                  LivePowerLineChart(readings: sampleReadings),
                  const ConsumptionBarChart(dailyKwh: {'12/01': 8.4, '12/02': 9.1}),
                ],
              ),
            ),
          ),
        ),
      );

      expect(find.text('LIVE HARDWARE'), findsOneWidget);
      expect(find.byType(LivePowerLineChart), findsOneWidget);
      expect(find.byType(ConsumptionBarChart), findsOneWidget);
    });
  });
}
