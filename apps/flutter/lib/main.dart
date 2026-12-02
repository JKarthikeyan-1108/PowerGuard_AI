import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:material_ui/material_ui.dart';
import 'firebase_options.dart';
import 'screens/auth/login_screen.dart';
import 'screens/home_shell.dart';
import 'services/auth_service.dart';
import 'services/backend_api_service.dart';
import 'services/firestore_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  var firebaseReady = false;
  if (DefaultFirebaseOptions.isCurrentPlatformConfigured) {
    await Firebase.initializeApp(
      options: DefaultFirebaseOptions.currentPlatform,
    );
    firebaseReady = true;
  }
  runApp(PowerGuardFlutterApp(firebaseReady: firebaseReady));
}

class PowerGuardFlutterApp extends StatelessWidget {
  final bool firebaseReady;

  const PowerGuardFlutterApp({super.key, required this.firebaseReady});

  @override
  Widget build(BuildContext context) {
    final theme = ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: const Color(0xFF0EA5E9),
        brightness: Brightness.dark,
      ),
      scaffoldBackgroundColor: const Color(0xFF0A1628),
    );

    return MaterialApp(
      title: 'POWERGUARD AI',
      debugShowCheckedModeBanner: false,
      theme: theme,
      home: firebaseReady ? const _AuthGate() : const _MissingConfigScreen(),
    );
  }
}

class _AuthGate extends StatefulWidget {
  const _AuthGate();

  @override
  State<_AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<_AuthGate> {
  late final AuthService _authService = AuthService();
  late final FirestoreService _firestoreService = FirestoreService();
  late final BackendApiService _backendApiService = BackendApiService(authService: _authService);

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<User?>(
      stream: _authService.authStateChanges,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Scaffold(body: Center(child: CircularProgressIndicator()));
        }
        final user = snapshot.data;
        if (user == null) {
          return LoginScreen(authService: _authService);
        }
        return HomeShell(
          uid: user.uid,
          authService: _authService,
          firestoreService: _firestoreService,
          backendApiService: _backendApiService,
        );
      },
    );
  }
}

class _MissingConfigScreen extends StatelessWidget {
  const _MissingConfigScreen();

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text(
            'Native Firebase options missing for this platform.\n'
            'Run `flutterfire configure --project=powerguard-3ef68` or pass '
            '`--dart-define=FIREBASE_ANDROID_API_KEY=...`.',
            textAlign: TextAlign.center,
          ),
        ),
      ),
    );
  }
}
