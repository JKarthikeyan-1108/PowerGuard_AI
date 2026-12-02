import 'dart:convert';
import 'package:http/http.dart' as http;
import 'auth_service.dart';

/// Authenticated HTTPS client communicating with the Node.js + Express backend
/// (which orchestrates ESP32 ingestion checks and FastAPI ML scoring).
class BackendApiService {
  static const String defaultBaseUrl = String.fromEnvironment(
    'POWERGUARD_API_URL',
    defaultValue: 'https://api.powerguard.example.com/api',
  );

  final String baseUrl;
  final AuthService _authService;
  final http.Client _client;

  BackendApiService({
    String? baseUrl,
    AuthService? authService,
    http.Client? client,
  })  : baseUrl = baseUrl ?? defaultBaseUrl,
        _authService = authService ?? AuthService(),
        _client = client ?? http.Client();

  Future<Map<String, dynamic>> checkHealth() async {
    final res = await _client.get(Uri.parse('$baseUrl/health'));
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> triggerSimulatedReading({
    required String meterId,
    required String mode,
  }) async {
    final token = await _authService.getIdToken();
    final res = await _client.post(
      Uri.parse('$baseUrl/simulator'),
      headers: {
        'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      },
      body: jsonEncode({'meterId': meterId, 'mode': mode}),
    );
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception('Backend returned HTTP ${res.statusCode}');
    }
    return jsonDecode(res.body) as Map<String, dynamic>;
  }
}
