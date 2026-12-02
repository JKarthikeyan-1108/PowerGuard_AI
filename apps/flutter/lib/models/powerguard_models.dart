import 'package:cloud_firestore/cloud_firestore.dart';

enum PowerGuardRole {
  consumer,
  utilityOperator,
  admin;

  static PowerGuardRole fromString(String? raw) {
    final norm = (raw ?? '').trim().toUpperCase();
    if (norm == 'UTILITY_OPERATOR' || norm == 'UTILITY_OFFICER' || norm == 'UTILITY') {
      return PowerGuardRole.utilityOperator;
    }
    if (norm == 'ADMIN' || norm == 'SUPER_ADMIN') {
      return PowerGuardRole.admin;
    }
    return PowerGuardRole.consumer;
  }

  bool get isElevated =>
      this == PowerGuardRole.utilityOperator || this == PowerGuardRole.admin;

  String get displayLabel {
    switch (this) {
      case PowerGuardRole.consumer:
        return 'CONSUMER';
      case PowerGuardRole.utilityOperator:
        return 'UTILITY OPERATOR';
      case PowerGuardRole.admin:
        return 'ADMIN';
    }
  }
}

enum AnomalyRiskTier {
  normal,
  suspicious,
  highRisk;

  String get label {
    switch (this) {
      case AnomalyRiskTier.normal:
        return 'NORMAL';
      case AnomalyRiskTier.suspicious:
        return 'SUSPICIOUS';
      case AnomalyRiskTier.highRisk:
        return 'HIGH_RISK';
    }
  }

  /// Aligns strictly with `apps/ai/trained_models/model_metadata.json` thresholds:
  /// - NORMAL: score > 0.02
  /// - SUSPICIOUS: -0.05 <= score <= 0.02
  /// - HIGH_RISK: score < -0.05 (potential anomaly requiring investigation)
  static AnomalyRiskTier fromIsolationForestScore(double score) {
    if (score > 0.02) return AnomalyRiskTier.normal;
    if (score >= -0.05) return AnomalyRiskTier.suspicious;
    return AnomalyRiskTier.highRisk;
  }
}

class AppUser {
  final String id;
  final String email;
  final String firstName;
  final String lastName;
  final String phone;
  final PowerGuardRole role;
  final String status;

  const AppUser({
    required this.id,
    required this.email,
    required this.firstName,
    required this.lastName,
    required this.phone,
    required this.role,
    required this.status,
  });

  String get fullName {
    final combined = '$firstName $lastName'.trim();
    return combined.isEmpty ? (email.isNotEmpty ? email : 'PowerGuard User') : combined;
  }

  factory AppUser.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    return AppUser.fromMap(doc.id, doc.data() ?? const <String, dynamic>{});
  }

  factory AppUser.fromMap(String id, Map<String, dynamic> data) {
    return AppUser(
      id: id,
      email: data['email'] as String? ?? '',
      firstName: data['firstName'] as String? ?? 'PowerGuard',
      lastName: data['lastName'] as String? ?? 'User',
      phone: data['phone'] as String? ?? '',
      role: PowerGuardRole.fromString(data['role'] as String?),
      status: data['status'] as String? ?? 'ACTIVE',
    );
  }
}

class SmartMeter {
  final String id;
  final String serialNumber;
  final String consumerId;
  final String consumerName;
  final String address;
  final String status;
  final String tariffPlan;
  final double baseTariffRate;
  final double lastVoltage;
  final double lastCurrent;
  final double lastPower;
  final double cumulativeEnergyKwh;

  const SmartMeter({
    required this.id,
    required this.serialNumber,
    required this.consumerId,
    required this.consumerName,
    required this.address,
    required this.status,
    required this.tariffPlan,
    required this.baseTariffRate,
    required this.lastVoltage,
    required this.lastCurrent,
    required this.lastPower,
    required this.cumulativeEnergyKwh,
  });

  factory SmartMeter.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    return SmartMeter.fromMap(doc.id, doc.data() ?? const <String, dynamic>{});
  }

  factory SmartMeter.fromMap(String id, Map<String, dynamic> data) {
    final location = data['location'];
    final address = location is Map<String, dynamic>
        ? (location['address'] as String? ?? '')
        : (data['address'] as String? ?? '');
    return SmartMeter(
      id: id,
      serialNumber: data['serialNumber'] as String? ?? id,
      consumerId: data['consumerId'] as String? ?? '',
      consumerName: data['consumerName'] as String? ?? '',
      address: address,
      status: data['status'] as String? ?? 'ACTIVE',
      tariffPlan: data['tariffPlan'] as String? ?? 'DOMESTIC_SLAB',
      baseTariffRate: _toDouble(data['baseTariffRate'], 7.5),
      lastVoltage: _toDouble(data['lastVoltage'], 0),
      lastCurrent: _toDouble(data['lastCurrent'], 0),
      lastPower: _toDouble(data['lastPower'], 0),
      cumulativeEnergyKwh: _toDouble(data['cumulativeEnergyKwh'], 0),
    );
  }

  Map<String, dynamic> toFirestore() {
    return {
      'id': id,
      'serialNumber': serialNumber,
      'consumerId': consumerId,
      'consumerName': consumerName,
      'location': {'lat': 13.0827, 'lng': 80.2707, 'address': address},
      'status': status,
      'tariffPlan': tariffPlan,
      'baseTariffRate': baseTariffRate,
      'cumulativeEnergyKwh': cumulativeEnergyKwh,
      'updatedAt': DateTime.now().toUtc().toIso8601String(),
    };
  }
}

class MeterReading {
  final String id;
  final String meterId;
  final String consumerId;
  final double voltage;
  final double current;
  final double power;
  final double cumulativeEnergyKwh;
  final double frequency;
  final double powerFactor;
  final String dataSource;
  final bool isSimulated;
  final String validationStatus;
  final DateTime timestamp;

  const MeterReading({
    required this.id,
    required this.meterId,
    required this.consumerId,
    required this.voltage,
    required this.current,
    required this.power,
    required this.cumulativeEnergyKwh,
    required this.frequency,
    required this.powerFactor,
    required this.dataSource,
    required this.isSimulated,
    required this.validationStatus,
    required this.timestamp,
  });

  factory MeterReading.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    return MeterReading.fromMap(doc.id, doc.data() ?? const <String, dynamic>{});
  }

  factory MeterReading.fromMap(String id, Map<String, dynamic> data) {
    final source = data['dataSource'] as String? ?? 'ESP32_PZEM004T';
    final simulated = data['isSimulated'] as bool? ?? source.contains('SIMULATOR');
    return MeterReading(
      id: id,
      meterId: data['meterId'] as String? ?? '',
      consumerId: data['consumerId'] as String? ?? '',
      voltage: _toDouble(data['voltage'], 0),
      current: _toDouble(data['current'], 0),
      power: _toDouble(data['power'], 0),
      cumulativeEnergyKwh: _toDouble(data['cumulativeEnergyKwh'], 0),
      frequency: _toDouble(data['frequency'], 50.0),
      powerFactor: _toDouble(data['powerFactor'], 0),
      dataSource: source,
      isSimulated: simulated,
      validationStatus: data['validationStatus'] as String? ?? 'VALID',
      timestamp: _toDate(data['timestamp']),
    );
  }
}

class AnomalyAlert {
  final String id;
  final String meterId;
  final String consumerId;
  final String title;
  final String description;
  final String severity;
  final String status;
  final String category;
  final double anomalyScore;
  final DateTime detectedAt;

  const AnomalyAlert({
    required this.id,
    required this.meterId,
    required this.consumerId,
    required this.title,
    required this.description,
    required this.severity,
    required this.status,
    required this.category,
    required this.anomalyScore,
    required this.detectedAt,
  });

  /// Non-accusatory advisory notice: outliers indicate investigation candidates only.
  String get investigationAdvisory =>
      'Potential consumption anomaly flagged for technical inspection (score: ${anomalyScore.toStringAsFixed(4)}). Physical meter or sensor verification is required.';

  AnomalyRiskTier get riskTier =>
      AnomalyRiskTier.fromIsolationForestScore(anomalyScore);

  factory AnomalyAlert.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    return AnomalyAlert.fromMap(doc.id, doc.data() ?? const <String, dynamic>{});
  }

  factory AnomalyAlert.fromMap(String id, Map<String, dynamic> data) {
    return AnomalyAlert(
      id: id,
      meterId: data['meterId'] as String? ?? '',
      consumerId: data['consumerId'] as String? ?? '',
      title: data['title'] as String? ?? 'Potential Load Anomaly',
      description: data['description'] as String? ?? '',
      severity: data['severity'] as String? ?? 'MODERATE',
      status: data['status'] as String? ?? 'OPEN',
      category: data['category'] as String? ?? 'TAMPER_BYPASS',
      anomalyScore: _toDouble(data['anomalyScore'], 0),
      detectedAt: _toDate(data['detectedAt'] ?? data['createdAt']),
    );
  }
}

class DeviceStatusInfo {
  final String meterId;
  final bool isOnline;
  final DateTime lastHeartbeat;
  final String firmwareVersion;

  const DeviceStatusInfo({
    required this.meterId,
    required this.isOnline,
    required this.lastHeartbeat,
    required this.firmwareVersion,
  });

  factory DeviceStatusInfo.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final data = doc.data() ?? const <String, dynamic>{};
    return DeviceStatusInfo(
      meterId: data['meterId'] as String? ?? doc.id,
      isOnline: data['isOnline'] as bool? ?? false,
      lastHeartbeat: _toDate(data['lastHeartbeat']),
      firmwareVersion: data['firmwareVersion'] as String? ?? '1.0.0',
    );
  }
}

double _toDouble(dynamic value, double fallback) {
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value) ?? fallback;
  return fallback;
}

DateTime _toDate(dynamic value) {
  if (value is Timestamp) return value.toDate();
  if (value is String) return DateTime.tryParse(value) ?? DateTime.now();
  return DateTime.now();
}
