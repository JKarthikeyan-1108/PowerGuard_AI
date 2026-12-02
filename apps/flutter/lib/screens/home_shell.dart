import 'package:material_ui/material_ui.dart';
import '../../models/powerguard_models.dart';
import '../../services/auth_service.dart';
import '../../services/backend_api_service.dart';
import '../../services/firestore_service.dart';
import 'alerts/alerts_screen.dart';
import 'analytics/analytics_screen.dart';
import 'dashboard/overview_screen.dart';
import 'devices/devices_screen.dart';
import 'live/live_telemetry_screen.dart';

class HomeShell extends StatefulWidget {
  final String uid;
  final AuthService authService;
  final FirestoreService firestoreService;
  final BackendApiService backendApiService;

  const HomeShell({
    super.key,
    required this.uid,
    required this.authService,
    required this.firestoreService,
    required this.backendApiService,
  });

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _selectedIndex = 0;

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<AppUser?>(
      stream: widget.firestoreService.streamUserProfile(widget.uid),
      builder: (context, snapshot) {
        final fbUser = widget.authService.currentUser;
        final appUser = snapshot.data ??
            AppUser(
              id: widget.uid,
              email: fbUser?.email ?? '',
              firstName: fbUser?.displayName ?? 'PowerGuard',
              lastName: '',
              phone: fbUser?.phoneNumber ?? '',
              role: PowerGuardRole.consumer,
              status: 'ACTIVE',
            );

        final pages = [
          OverviewScreen(user: appUser, firestoreService: widget.firestoreService),
          LiveTelemetryScreen(user: appUser, firestoreService: widget.firestoreService),
          AnalyticsScreen(user: appUser, firestoreService: widget.firestoreService),
          AlertsScreen(user: appUser, firestoreService: widget.firestoreService),
          DevicesScreen(
            user: appUser,
            firestoreService: widget.firestoreService,
            backendApiService: widget.backendApiService,
          ),
        ];

        final isWide = MediaQuery.sizeOf(context).width >= 840;
        const destinations = [
          NavigationDestination(icon: Icon(Icons.dashboard_outlined), label: 'Dashboard'),
          NavigationDestination(icon: Icon(Icons.sensors), label: 'Live'),
          NavigationDestination(icon: Icon(Icons.bar_chart), label: 'Analytics'),
          NavigationDestination(icon: Icon(Icons.notifications_active_outlined), label: 'Alerts'),
          NavigationDestination(icon: Icon(Icons.memory), label: 'Devices'),
        ];

        return Scaffold(
          appBar: AppBar(
            title: const Text('POWERGUARD AI'),
            actions: [
              IconButton(
                tooltip: 'Sign Out',
                onPressed: widget.authService.signOut,
                icon: const Icon(Icons.logout),
              ),
            ],
          ),
          body: Row(
            children: [
              if (isWide)
                NavigationRail(
                  selectedIndex: _selectedIndex,
                  onDestinationSelected: (idx) => setState(() => _selectedIndex = idx),
                  labelType: NavigationRailLabelType.all,
                  destinations: destinations
                      .map((d) => NavigationRailDestination(icon: d.icon, label: Text(d.label)))
                      .toList(),
                ),
              Expanded(child: pages[_selectedIndex]),
            ],
          ),
          bottomNavigationBar: isWide
              ? null
              : NavigationBar(
                  selectedIndex: _selectedIndex,
                  onDestinationSelected: (idx) => setState(() => _selectedIndex = idx),
                  destinations: destinations,
                ),
        );
      },
    );
  }
}
