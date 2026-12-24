import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart'
    show TargetPlatform, defaultTargetPlatform, kIsWeb;

/// Firebase platform configuration for project `powerguard-3ef68`.
/// Web uses the active Firebase Web SDK configuration; Android/iOS can be
/// populated via `flutterfire configure --project=powerguard-3ef68` or
/// `--dart-define=FIREBASE_ANDROID_API_KEY=...`.
class DefaultFirebaseOptions {
  static const String _webApiKey = String.fromEnvironment(
    'FIREBASE_WEB_API_KEY',
    defaultValue: '',
  );
  static const String _androidApiKey = String.fromEnvironment(
    'FIREBASE_ANDROID_API_KEY',
    defaultValue: '',
  );
  static const String _androidAppId = String.fromEnvironment(
    'FIREBASE_ANDROID_APP_ID',
    defaultValue: '',
  );
  static const String _iosApiKey = String.fromEnvironment(
    'FIREBASE_IOS_API_KEY',
    defaultValue: '',
  );
  static const String _iosAppId = String.fromEnvironment(
    'FIREBASE_IOS_APP_ID',
    defaultValue: '',
  );

  static bool get isCurrentPlatformConfigured {
    if (kIsWeb) return _webApiKey.isNotEmpty;
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        return _androidApiKey.isNotEmpty && _androidAppId.isNotEmpty;
      case TargetPlatform.iOS:
        return _iosApiKey.isNotEmpty && _iosAppId.isNotEmpty;
      default:
        return false;
    }
  }

  static FirebaseOptions get currentPlatform {
    if (kIsWeb) {
      return web;
    }
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        return android;
      case TargetPlatform.iOS:
        return ios;
      default:
        return web;
    }
  }

  static const FirebaseOptions web = FirebaseOptions(
    apiKey: _webApiKey,
    appId: '1:823064733841:web:4e417eac4fb90dd4333730',
    messagingSenderId: '823064733841',
    projectId: 'powerguard-3ef68',
    authDomain: 'powerguard-3ef68.firebaseapp.com',
    storageBucket: 'powerguard-3ef68.firebasestorage.app',
    measurementId: 'G-BZ8XTVJ7NQ',
  );

  static const FirebaseOptions android = FirebaseOptions(
    apiKey: _androidApiKey,
    appId: _androidAppId,
    messagingSenderId: '823064733841',
    projectId: 'powerguard-3ef68',
    storageBucket: 'powerguard-3ef68.firebasestorage.app',
  );

  static const FirebaseOptions ios = FirebaseOptions(
    apiKey: _iosApiKey,
    appId: _iosAppId,
    messagingSenderId: '823064733841',
    projectId: 'powerguard-3ef68',
    storageBucket: 'powerguard-3ef68.firebasestorage.app',
    iosBundleId: 'com.powerguard.app',
  );
}
