import 'package:firebase_auth/firebase_auth.dart';
import 'package:material_ui/material_ui.dart';
import '../../services/auth_service.dart';

enum _AuthViewMode { emailLogin, register, phoneOtp }

/// Module 1: Unified Firebase Authentication screen supporting Email/Password,
/// Consumer Registration, Google Sign-In, Phone OTP, and Password Reset.
class LoginScreen extends StatefulWidget {
  final AuthService authService;

  const LoginScreen({super.key, required this.authService});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _firstNameCtrl = TextEditingController();
  final _lastNameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();

  _AuthViewMode _mode = _AuthViewMode.emailLogin;
  bool _loading = false;
  String? _statusMessage;
  bool _statusIsError = false;
  String? _verificationId;

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    _firstNameCtrl.dispose();
    _lastNameCtrl.dispose();
    _phoneCtrl.dispose();
    _otpCtrl.dispose();
    super.dispose();
  }

  Future<void> _submitEmailAuth() async {
    setState(() {
      _loading = true;
      _statusMessage = null;
    });
    try {
      if (_mode == _AuthViewMode.emailLogin) {
        await widget.authService.signInWithEmail(
          _emailCtrl.text,
          _passwordCtrl.text,
        );
      } else {
        await widget.authService.registerWithEmail(
          email: _emailCtrl.text,
          password: _passwordCtrl.text,
          firstName: _firstNameCtrl.text.isEmpty ? 'Consumer' : _firstNameCtrl.text,
          lastName: _lastNameCtrl.text.isEmpty ? 'User' : _lastNameCtrl.text,
          phone: _phoneCtrl.text,
        );
      }
    } on FirebaseAuthException catch (e) {
      _setStatus(e.message ?? 'Authentication failed.', isError: true);
    } catch (e) {
      _setStatus(e.toString(), isError: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _handleGoogleSignIn() async {
    setState(() {
      _loading = true;
      _statusMessage = null;
    });
    try {
      await widget.authService.signInWithGoogle();
    } on FirebaseAuthException catch (e) {
      _setStatus(e.message ?? 'Google Sign-In failed.', isError: true);
    } catch (e) {
      _setStatus('Google Sign-In unavailable: $e', isError: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _sendOtp() async {
    setState(() {
      _loading = true;
      _statusMessage = null;
    });
    await widget.authService.verifyPhoneNumber(
      phoneNumber: _phoneCtrl.text,
      onCodeSent: (verificationId, _) {
        if (!mounted) return;
        setState(() {
          _verificationId = verificationId;
          _loading = false;
        });
        _setStatus('Verification OTP sent to ${_phoneCtrl.text}.', isError: false);
      },
      onVerificationFailed: (error) {
        if (!mounted) return;
        setState(() => _loading = false);
        _setStatus(error.message ?? 'Phone verification failed.', isError: true);
      },
      onAutoVerified: (credential) async {
        await FirebaseAuth.instance.signInWithCredential(credential);
      },
    );
  }

  Future<void> _verifyOtp() async {
    if (_verificationId == null || _verificationId!.isEmpty) {
      _setStatus('Please request an OTP first.', isError: true);
      return;
    }
    setState(() {
      _loading = true;
      _statusMessage = null;
    });
    try {
      await widget.authService.signInWithPhoneOtp(
        verificationId: _verificationId!,
        smsCode: _otpCtrl.text,
      );
    } on FirebaseAuthException catch (e) {
      _setStatus(e.message ?? 'Invalid verification code.', isError: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _sendPasswordReset() async {
    if (_emailCtrl.text.trim().isEmpty) {
      _setStatus('Enter your email address first to reset your password.', isError: true);
      return;
    }
    setState(() => _loading = true);
    try {
      await widget.authService.sendPasswordReset(_emailCtrl.text);
      _setStatus('Password reset email dispatched.', isError: false);
    } on FirebaseAuthException catch (e) {
      _setStatus(e.message ?? 'Reset request failed.', isError: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _setStatus(String msg, {required bool isError}) {
    setState(() {
      _statusMessage = msg;
      _statusIsError = isError;
    });
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Scaffold(
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 440),
            child: Card(
              elevation: 2,
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Icon(Icons.bolt_rounded, size: 48, color: cs.primary),
                    const SizedBox(height: 8),
                    Text(
                      'POWERGUARD AI',
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                            fontWeight: FontWeight.w800,
                          ),
                    ),
                    Text(
                      'Smart Grid Telemetry & Anomaly Analytics',
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    const SizedBox(height: 20),
                    SegmentedButton<_AuthViewMode>(
                      segments: const [
                        ButtonSegment(value: _AuthViewMode.emailLogin, label: Text('Login')),
                        ButtonSegment(value: _AuthViewMode.register, label: Text('Register')),
                        ButtonSegment(value: _AuthViewMode.phoneOtp, label: Text('Phone OTP')),
                      ],
                      selected: {_mode},
                      onSelectionChanged: (sel) => setState(() {
                        _mode = sel.first;
                        _statusMessage = null;
                      }),
                    ),
                    const SizedBox(height: 16),
                    if (_statusMessage != null)
                      Container(
                        margin: const EdgeInsets.only(bottom: 14),
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: _statusIsError
                              ? cs.errorContainer
                              : const Color(0xFFDCFCE7),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          _statusMessage!,
                          style: TextStyle(
                            color: _statusIsError
                                ? cs.onErrorContainer
                                : const Color(0xFF166534),
                          ),
                        ),
                      ),
                    if (_mode == _AuthViewMode.phoneOtp) ...[
                      TextField(
                        controller: _phoneCtrl,
                        keyboardType: TextInputType.phone,
                        decoration: const InputDecoration(
                          labelText: 'Phone Number (e.g. +919876543210)',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 10),
                      OutlinedButton(
                        onPressed: _loading ? null : _sendOtp,
                        child: const Text('Send OTP'),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _otpCtrl,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: '6-digit SMS Code',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 14),
                      FilledButton(
                        onPressed: _loading ? null : _verifyOtp,
                        child: const Text('Verify OTP & Sign In'),
                      ),
                    ] else ...[
                      if (_mode == _AuthViewMode.register) ...[
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _firstNameCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'First Name',
                                  border: OutlineInputBorder(),
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: TextField(
                                controller: _lastNameCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'Last Name',
                                  border: OutlineInputBorder(),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                      ],
                      TextField(
                        controller: _emailCtrl,
                        keyboardType: TextInputType.emailAddress,
                        decoration: const InputDecoration(
                          labelText: 'Email Address',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _passwordCtrl,
                        obscureText: true,
                        decoration: const InputDecoration(
                          labelText: 'Password',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 14),
                      FilledButton(
                        onPressed: _loading ? null : _submitEmailAuth,
                        child: Text(
                          _loading
                              ? 'Authenticating...'
                              : (_mode == _AuthViewMode.emailLogin
                                  ? 'Sign In'
                                  : 'Create Account'),
                        ),
                      ),
                      if (_mode == _AuthViewMode.emailLogin)
                        TextButton(
                          onPressed: _loading ? null : _sendPasswordReset,
                          child: const Text('Forgot Password?'),
                        ),
                      const Divider(height: 24),
                      OutlinedButton.icon(
                        onPressed: _loading ? null : _handleGoogleSignIn,
                        icon: const Icon(Icons.login),
                        label: const Text('Continue with Google'),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
