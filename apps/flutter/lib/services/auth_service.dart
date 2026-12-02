import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';

/// Unified Firebase Authentication service supporting:
/// 1. Email/Password login & Consumer registration
/// 2. Google Sign-In (`signInWithPopup` on Web, `GoogleSignIn.instance.authenticate()` on Mobile)
/// 3. Phone OTP verification
class AuthService {
  final FirebaseAuth _auth;
  final FirebaseFirestore _db;
  bool _googleInitialized = false;

  AuthService({FirebaseAuth? auth, FirebaseFirestore? firestore})
      : _auth = auth ?? FirebaseAuth.instance,
        _db = firestore ?? FirebaseFirestore.instance;

  Stream<User?> get authStateChanges => _auth.authStateChanges();
  User? get currentUser => _auth.currentUser;

  Future<void> _ensureGoogleInitialized() async {
    if (!kIsWeb && !_googleInitialized) {
      await GoogleSignIn.instance.initialize();
      _googleInitialized = true;
    }
  }

  Future<UserCredential> signInWithEmail(String email, String password) async {
    final cred = await _auth.signInWithEmailAndPassword(
      email: email.trim().toLowerCase(),
      password: password,
    );
    if (cred.user != null) {
      await ensureUserProfileDoc(cred.user!);
    }
    return cred;
  }

  Future<UserCredential> registerWithEmail({
    required String email,
    required String password,
    required String firstName,
    required String lastName,
    String? phone,
  }) async {
    final cred = await _auth.createUserWithEmailAndPassword(
      email: email.trim().toLowerCase(),
      password: password,
    );
    final user = cred.user;
    if (user != null) {
      await user.updateDisplayName('$firstName $lastName'.trim());
      await _db.collection('users').doc(user.uid).set({
        'id': user.uid,
        'email': email.trim().toLowerCase(),
        'firstName': firstName.trim(),
        'lastName': lastName.trim(),
        'phone': (phone ?? '').trim(),
        'role': 'CONSUMER',
        'status': 'ACTIVE',
        'isVerified': false,
        'createdAt': DateTime.now().toUtc().toIso8601String(),
        'updatedAt': DateTime.now().toUtc().toIso8601String(),
      }, SetOptions(merge: true));
    }
    return cred;
  }

  Future<UserCredential> signInWithGoogle() async {
    UserCredential cred;
    if (kIsWeb) {
      final provider = GoogleAuthProvider()
        ..addScope('email')
        ..addScope('profile');
      cred = await _auth.signInWithPopup(provider);
    } else {
      await _ensureGoogleInitialized();
      final googleUser = await GoogleSignIn.instance.authenticate();
      final googleAuth = googleUser.authentication;
      final oauthCred = GoogleAuthProvider.credential(idToken: googleAuth.idToken);
      cred = await _auth.signInWithCredential(oauthCred);
    }
    if (cred.user != null) {
      await ensureUserProfileDoc(cred.user!);
    }
    return cred;
  }

  Future<void> verifyPhoneNumber({
    required String phoneNumber,
    required void Function(String verificationId, int? resendToken) onCodeSent,
    required void Function(FirebaseAuthException error) onVerificationFailed,
    required void Function(PhoneAuthCredential credential) onAutoVerified,
  }) async {
    final formatted = formatE164(phoneNumber);
    await _auth.verifyPhoneNumber(
      phoneNumber: formatted,
      verificationCompleted: onAutoVerified,
      verificationFailed: onVerificationFailed,
      codeSent: onCodeSent,
      codeAutoRetrievalTimeout: (_) {},
    );
  }

  Future<UserCredential> signInWithPhoneOtp({
    required String verificationId,
    required String smsCode,
  }) async {
    final credential = PhoneAuthProvider.credential(
      verificationId: verificationId,
      smsCode: smsCode.trim(),
    );
    final cred = await _auth.signInWithCredential(credential);
    if (cred.user != null) {
      await ensureUserProfileDoc(cred.user!);
    }
    return cred;
  }

  Future<void> sendPasswordReset(String email) {
    return _auth.sendPasswordResetEmail(email: email.trim().toLowerCase());
  }

  Future<String?> getIdToken() async {
    return _auth.currentUser?.getIdToken();
  }

  Future<void> signOut() async {
    if (!kIsWeb && _googleInitialized) {
      await GoogleSignIn.instance.signOut();
    }
    await _auth.signOut();
  }

  Future<void> ensureUserProfileDoc(User user) async {
    final ref = _db.collection('users').doc(user.uid);
    final snap = await ref.get();
    if (snap.exists) return;

    final parts = (user.displayName ?? '').trim().split(RegExp(r'\s+'));
    await ref.set({
      'id': user.uid,
      'email': user.email ?? '',
      'firstName': parts.isNotEmpty && parts.first.isNotEmpty ? parts.first : 'PowerGuard',
      'lastName': parts.length > 1 ? parts.sublist(1).join(' ') : 'Consumer',
      'phone': user.phoneNumber ?? '',
      'role': 'CONSUMER',
      'status': 'ACTIVE',
      'isVerified': user.emailVerified || (user.phoneNumber ?? '').isNotEmpty,
      'createdAt': DateTime.now().toUtc().toIso8601String(),
      'updatedAt': DateTime.now().toUtc().toIso8601String(),
    }, SetOptions(merge: true));
  }

  static String formatE164(String raw) {
    final trimmed = raw.trim();
    if (trimmed.startsWith('+')) {
      return '+${trimmed.substring(1).replaceAll(RegExp(r'[^0-9]'), '')}';
    }
    final digits = trimmed.replaceAll(RegExp(r'[^0-9]'), '');
    if (digits.length == 10) return '+91$digits';
    return digits.isEmpty ? trimmed : '+$digits';
  }
}
