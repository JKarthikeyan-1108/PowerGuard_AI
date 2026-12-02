import 'package:cloud_firestore/cloud_firestore.dart';
import '../models/powerguard_models.dart';

/// Encapsulated Cloud Firestore data access service respecting role-based
/// ownership queries and performing client-side sorting to avoid missing
/// composite index errors during initial deployments.
class FirestoreService {
  final FirebaseFirestore _db;

  FirestoreService({FirebaseFirestore? firestore})
      : _db = firestore ?? FirebaseFirestore.instance;

  Stream<AppUser?> streamUserProfile(String uid) {
    return _db.collection('users').doc(uid).snapshots().map((doc) {
      if (!doc.exists) return null;
      return AppUser.fromFirestore(doc);
    });
  }

  Stream<List<SmartMeter>> streamMeters(String uid, PowerGuardRole role) {
    final Query<Map<String, dynamic>> query = role.isElevated
        ? _db.collection('meters').limit(50)
        : _db.collection('meters').where('consumerId', isEqualTo: uid);

    return query.snapshots().map((snap) {
      final list = snap.docs.map(SmartMeter.fromFirestore).toList();
      list.sort((a, b) => a.serialNumber.compareTo(b.serialNumber));
      return list;
    });
  }

  Stream<List<MeterReading>> streamReadings(
    String uid,
    PowerGuardRole role, {
    String? meterId,
  }) {
    Query<Map<String, dynamic>> query = role.isElevated
        ? _db.collection('readings').limit(60)
        : _db.collection('readings').where('consumerId', isEqualTo: uid).limit(60);

    if (meterId != null && meterId.isNotEmpty) {
      query = query.where('meterId', isEqualTo: meterId);
    }

    return query.snapshots().map((snap) {
      final list = snap.docs.map(MeterReading.fromFirestore).toList();
      list.sort((a, b) => b.timestamp.compareTo(a.timestamp));
      return list;
    });
  }

  Stream<List<AnomalyAlert>> streamAlerts(String uid, PowerGuardRole role) {
    final Query<Map<String, dynamic>> query = role.isElevated
        ? _db.collection('alerts').limit(50)
        : _db.collection('alerts').where('consumerId', isEqualTo: uid).limit(50);

    return query.snapshots().map((snap) {
      final list = snap.docs.map(AnomalyAlert.fromFirestore).toList();
      list.sort((a, b) => b.detectedAt.compareTo(a.detectedAt));
      return list;
    });
  }

  Stream<List<DeviceStatusInfo>> streamDeviceStatuses() {
    return _db.collection('deviceStatus').limit(50).snapshots().map(
          (snap) => snap.docs.map(DeviceStatusInfo.fromFirestore).toList(),
        );
  }

  Future<void> registerMeter(SmartMeter meter) async {
    await _db
        .collection('meters')
        .doc(meter.id)
        .set(meter.toFirestore(), SetOptions(merge: true));
  }

  Future<void> updateAlertStatus(String alertId, String nextStatus) async {
    await _db.collection('alerts').doc(alertId).update({
      'status': nextStatus,
      if (nextStatus == 'RESOLVED' || nextStatus == 'FALSE_POSITIVE')
        'resolvedAt': DateTime.now().toUtc().toIso8601String(),
    });
  }
}
