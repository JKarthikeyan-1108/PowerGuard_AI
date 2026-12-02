import 'package:material_ui/material_ui.dart';
import '../../models/powerguard_models.dart';
import '../../services/backend_api_service.dart';
import '../../services/firestore_service.dart';

/// Module 6: Smart Meter Device Registration & Management backed by Cloud Firestore
/// and Node.js HTTPS REST orchestration.
class DevicesScreen extends StatefulWidget {
  final AppUser user;
  final FirestoreService firestoreService;
  final BackendApiService backendApiService;

  const DevicesScreen({
    super.key,
    required this.user,
    required this.firestoreService,
    required this.backendApiService,
  });

  @override
  State<DevicesScreen> createState() => _DevicesScreenState();
}

class _DevicesScreenState extends State<DevicesScreen> {
  final _serialCtrl = TextEditingController();
  final _addressCtrl = TextEditingController();
  String? _statusFeedback;

  @override
  void dispose() {
    _serialCtrl.dispose();
    _addressCtrl.dispose();
    super.dispose();
  }

  Future<void> _registerMeter() async {
    final serial = _serialCtrl.text.trim();
    if (serial.isEmpty) return;

    final meter = SmartMeter(
      id: serial,
      serialNumber: serial,
      consumerId: widget.user.id,
      consumerName: widget.user.fullName,
      address: _addressCtrl.text.trim(),
      status: 'ACTIVE',
      tariffPlan: 'DOMESTIC_SLAB',
      baseTariffRate: 7.5,
      lastVoltage: 0,
      lastCurrent: 0,
      lastPower: 0,
      cumulativeEnergyKwh: 0,
    );

    try {
      await widget.firestoreService.registerMeter(meter);
      _serialCtrl.clear();
      _addressCtrl.clear();
      if (mounted) {
        setState(() => _statusFeedback = 'Meter ${meter.serialNumber} saved to Firestore.');
      }
    } catch (e) {
      if (mounted) {
        setState(() => _statusFeedback = 'Registration failed (check Firestore role permissions): $e');
      }
    }
  }

  Future<void> _checkBackendHealth() async {
    try {
      final res = await widget.backendApiService.checkHealth();
      if (mounted) {
        setState(() => _statusFeedback = 'Backend Status: ${res['status'] ?? 'OK'}');
      }
    } catch (e) {
      if (mounted) {
        setState(() => _statusFeedback = 'Backend unreachable: $e');
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'Smart Meter Devices (ESP32 + PZEM-004T)',
              style: Theme.of(context).textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
            ),
            OutlinedButton.icon(
              onPressed: _checkBackendHealth,
              icon: const Icon(Icons.cloud_done_outlined),
              label: const Text('Ping Node API'),
            ),
          ],
        ),
        if (_statusFeedback != null) ...[
          const SizedBox(height: 10),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Text(_statusFeedback!),
            ),
          ),
        ],
        if (widget.user.role.isElevated) ...[
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Register New Meter Node', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _serialCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Meter Serial (e.g. PG-ESP32-001)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _addressCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Installation Address',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 10),
                  FilledButton(
                    onPressed: _registerMeter,
                    child: const Text('Save Device to Cloud Firestore'),
                  ),
                ],
              ),
            ),
          ),
        ],
        const SizedBox(height: 16),
        StreamBuilder<List<SmartMeter>>(
          stream: widget.firestoreService.streamMeters(widget.user.id, widget.user.role),
          builder: (context, snapshot) {
            final meters = snapshot.data ?? const <SmartMeter>[];
            if (meters.isEmpty) {
              return const Padding(
                padding: EdgeInsets.all(24),
                child: Center(child: Text('No registered meters assigned to this account.')),
              );
            }
            return Column(
              children: meters
                  .map(
                    (m) => Card(
                      margin: const EdgeInsets.only(bottom: 10),
                      child: ListTile(
                        leading: const Icon(Icons.developer_board_outlined),
                        title: Text('${m.serialNumber} (${m.status})'),
                        subtitle: Text('${m.address.isEmpty ? "Grid Feeder Node" : m.address} · ${m.tariffPlan}'),
                        trailing: Text('${m.cumulativeEnergyKwh.toStringAsFixed(1)} kWh'),
                      ),
                    ),
                  )
                  .toList(),
            );
          },
        ),
      ],
    );
  }
}
