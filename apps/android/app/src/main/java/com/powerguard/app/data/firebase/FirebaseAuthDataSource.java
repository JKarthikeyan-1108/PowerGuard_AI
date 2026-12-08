package com.powerguard.app.data.firebase;

import android.app.Activity;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;

import com.google.firebase.FirebaseException;
import com.google.firebase.FirebaseNetworkException;
import com.google.firebase.FirebaseTooManyRequestsException;
import com.google.firebase.auth.AuthCredential;
import com.google.firebase.auth.EmailAuthProvider;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException;
import com.google.firebase.auth.FirebaseAuthInvalidUserException;
import com.google.firebase.auth.FirebaseAuthRecentLoginRequiredException;
import com.google.firebase.auth.FirebaseAuthUserCollisionException;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.auth.GetTokenResult;
import com.google.firebase.auth.GoogleAuthProvider;
import com.google.firebase.auth.PhoneAuthCredential;
import com.google.firebase.auth.PhoneAuthOptions;
import com.google.firebase.auth.PhoneAuthProvider;
import com.google.firebase.auth.UserProfileChangeRequest;
import com.google.firebase.firestore.DocumentSnapshot;
import com.google.firebase.firestore.FirebaseFirestore;
import com.google.firebase.firestore.SetOptions;
import com.powerguard.app.data.local.SecureSessionManager;
import com.powerguard.app.data.models.AuthModels;
import com.powerguard.app.data.models.Resource;
import com.powerguard.app.data.models.User;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Handles Firebase Authentication (Email/Password, Google Sign-In, Phone Auth, Password Reset,
 * Session Refresh, and Account Deletion) backed by Cloud Firestore user profiles.
 */
public class FirebaseAuthDataSource {

    private final SecureSessionManager sessionManager;
    private String pendingVerificationId;
    private String pendingPhoneNumber;
    private PhoneAuthProvider.ForceResendingToken resendToken;

    public FirebaseAuthDataSource(@NonNull SecureSessionManager sessionManager) {
        this.sessionManager = sessionManager;
    }

    public LiveData<Resource<User>> loginWithEmail(@NonNull String email, @NonNull String password) {
        MutableLiveData<Resource<User>> result = new MutableLiveData<>();
        FirebaseAuth auth = FirebaseClientProvider.getAuth();
        if (auth == null) {
            result.setValue(Resource.error("Firebase is not initialized.", null));
            return result;
        }
        result.setValue(Resource.loading(null));
        auth.signInWithEmailAndPassword(email.trim().toLowerCase(Locale.ROOT), password)
                .addOnSuccessListener(authResult -> syncUserAndEmit(authResult.getUser(), null, result))
                .addOnFailureListener(e -> result.postValue(Resource.error(mapAuthError(e), null)));
        return result;
    }

    public LiveData<Resource<User>> registerConsumer(@NonNull AuthModels.RegisterRequest req) {
        MutableLiveData<Resource<User>> result = new MutableLiveData<>();
        FirebaseAuth auth = FirebaseClientProvider.getAuth();
        if (auth == null) {
            result.setValue(Resource.error("Firebase is not initialized.", null));
            return result;
        }
        result.setValue(Resource.loading(null));
        auth.createUserWithEmailAndPassword(req.email.trim().toLowerCase(Locale.ROOT), req.password)
                .addOnSuccessListener(authResult -> {
                    FirebaseUser fbUser = authResult.getUser();
                    if (fbUser == null) {
                        result.postValue(Resource.error("Registration failed: no user returned.", null));
                        return;
                    }
                    String displayName = (req.firstName + " " + req.lastName).trim();
                    fbUser.updateProfile(new UserProfileChangeRequest.Builder().setDisplayName(displayName).build());
                    syncUserAndEmit(fbUser, req, result);
                })
                .addOnFailureListener(e -> result.postValue(Resource.error(mapAuthError(e), null)));
        return result;
    }

    public LiveData<Resource<User>> loginWithGoogle(@NonNull String idToken) {
        MutableLiveData<Resource<User>> result = new MutableLiveData<>();
        FirebaseAuth auth = FirebaseClientProvider.getAuth();
        if (auth == null) {
            result.setValue(Resource.error("Firebase is not initialized.", null));
            return result;
        }
        result.setValue(Resource.loading(null));
        AuthCredential credential = GoogleAuthProvider.getCredential(idToken, null);
        auth.signInWithCredential(credential)
                .addOnSuccessListener(authResult -> syncUserAndEmit(authResult.getUser(), null, result))
                .addOnFailureListener(e -> result.postValue(Resource.error(mapAuthError(e), null)));
        return result;
    }

    public LiveData<Resource<String>> sendPhoneOtp(
            @Nullable Activity activity,
            @NonNull String rawPhone,
            @Nullable MutableLiveData<Resource<User>> autoVerifiedAuthTarget
    ) {
        return sendPhoneOtp(activity, rawPhone, false, autoVerifiedAuthTarget);
    }

    public LiveData<Resource<String>> sendPhoneOtp(
            @Nullable Activity activity,
            @NonNull String rawPhone,
            boolean isResend,
            @Nullable MutableLiveData<Resource<User>> autoVerifiedAuthTarget
    ) {
        MutableLiveData<Resource<String>> result = new MutableLiveData<>();
        FirebaseAuth auth = FirebaseClientProvider.getAuth();
        if (auth == null) {
            result.setValue(Resource.error("Firebase is not initialized. Check google-services.json configuration.", null));
            return result;
        }
        if (activity == null) {
            result.setValue(Resource.error("An active screen is required for phone verification.", null));
            return result;
        }
        String e164Phone = FirestoreMapper.formatE164Phone(rawPhone);
        if (!e164Phone.equals(pendingPhoneNumber)) {
            pendingVerificationId = null;
            resendToken = null;
            pendingPhoneNumber = e164Phone;
        }
        result.setValue(Resource.loading(null));

        PhoneAuthOptions.Builder builder = PhoneAuthOptions.newBuilder(auth)
                .setPhoneNumber(e164Phone)
                .setTimeout(60L, TimeUnit.SECONDS)
                .setActivity(activity)
                .setCallbacks(new PhoneAuthProvider.OnVerificationStateChangedCallbacks() {
                    @Override
                    public void onVerificationCompleted(@NonNull PhoneAuthCredential credential) {
                        if (autoVerifiedAuthTarget != null) {
                            autoVerifiedAuthTarget.postValue(Resource.loading(null));
                            signInWithPhoneCredential(credential, autoVerifiedAuthTarget);
                        } else {
                            result.postValue(Resource.success("Phone verified automatically."));
                        }
                    }

                    @Override
                    public void onVerificationFailed(@NonNull FirebaseException e) {
                        result.postValue(Resource.error(mapAuthError(e), null));
                    }

                    @Override
                    public void onCodeSent(
                            @NonNull String verificationId,
                            @NonNull PhoneAuthProvider.ForceResendingToken token
                    ) {
                        pendingVerificationId = verificationId;
                        pendingPhoneNumber = e164Phone;
                        resendToken = token;
                        result.postValue(Resource.success("Verification OTP sent to " + e164Phone));
                    }
                });

        if (isResend && resendToken != null) {
            builder.setForceResendingToken(resendToken);
        }
        PhoneAuthProvider.verifyPhoneNumber(builder.build());
        return result;
    }

    public LiveData<Resource<User>> verifyPhoneOtp(@NonNull String rawPhone, @NonNull String code) {
        MutableLiveData<Resource<User>> result = new MutableLiveData<>();
        if (pendingVerificationId == null || pendingVerificationId.isEmpty()) {
            result.setValue(Resource.error("Request an OTP code first.", null));
            return result;
        }
        result.setValue(Resource.loading(null));
        PhoneAuthCredential credential = PhoneAuthProvider.getCredential(pendingVerificationId, code.trim());
        signInWithPhoneCredential(credential, result);
        return result;
    }

    private void signInWithPhoneCredential(
            @NonNull PhoneAuthCredential credential,
            @NonNull MutableLiveData<Resource<User>> result
    ) {
        FirebaseAuth auth = FirebaseClientProvider.getAuth();
        if (auth == null) {
            result.postValue(Resource.error("Firebase is not initialized.", null));
            return;
        }
        auth.signInWithCredential(credential)
                .addOnSuccessListener(authResult -> syncUserAndEmit(authResult.getUser(), null, result))
                .addOnFailureListener(e -> result.postValue(Resource.error(mapAuthError(e), null)));
    }

    public LiveData<Resource<String>> sendPasswordReset(@NonNull String email) {
        MutableLiveData<Resource<String>> result = new MutableLiveData<>();
        FirebaseAuth auth = FirebaseClientProvider.getAuth();
        if (auth == null) {
            result.setValue(Resource.error("Firebase is not initialized.", null));
            return result;
        }
        result.setValue(Resource.loading(null));
        auth.sendPasswordResetEmail(email.trim().toLowerCase(Locale.ROOT))
                .addOnSuccessListener(unused -> result.postValue(Resource.success(
                        "Password reset email sent to " + email.trim() + ". Check your inbox.")))
                .addOnFailureListener(e -> result.postValue(Resource.error(mapAuthError(e), null)));
        return result;
    }

    public LiveData<Resource<String>> changePassword(@NonNull String currentPassword, @NonNull String newPassword) {
        MutableLiveData<Resource<String>> result = new MutableLiveData<>();
        FirebaseAuth auth = FirebaseClientProvider.getAuth();
        FirebaseUser fbUser = auth != null ? auth.getCurrentUser() : null;
        if (fbUser == null || fbUser.getEmail() == null) {
            result.setValue(Resource.error("Password updates require an email-based signed-in account.", null));
            return result;
        }
        result.setValue(Resource.loading(null));
        AuthCredential credential = EmailAuthProvider.getCredential(fbUser.getEmail(), currentPassword);
        fbUser.reauthenticate(credential)
                .addOnSuccessListener(unused -> fbUser.updatePassword(newPassword)
                        .addOnSuccessListener(u -> result.postValue(Resource.success("Password updated successfully.")))
                        .addOnFailureListener(e -> result.postValue(Resource.error(mapAuthError(e), null))))
                .addOnFailureListener(e -> result.postValue(Resource.error(mapAuthError(e), null)));
        return result;
    }

    public LiveData<Resource<User>> refreshSessionProfile() {
        MutableLiveData<Resource<User>> result = new MutableLiveData<>();
        FirebaseAuth auth = FirebaseClientProvider.getAuth();
        FirebaseUser fbUser = auth != null ? auth.getCurrentUser() : null;
        if (fbUser == null) {
            sessionManager.clearSession();
            result.setValue(Resource.error("No active Firebase session.", null));
            return result;
        }
        result.setValue(Resource.loading(null));
        syncUserAndEmit(fbUser, null, result);
        return result;
    }

    public void signOut() {
        FirebaseAuth auth = FirebaseClientProvider.getAuth();
        if (auth != null) {
            auth.signOut();
        }
    }

    public void deleteCurrentUserAndScrubProfile(
            @NonNull Runnable onCleanupComplete,
            @NonNull MutableLiveData<Resource<String>> result
    ) {
        FirebaseAuth auth = FirebaseClientProvider.getAuth();
        FirebaseFirestore db = FirebaseClientProvider.getFirestore();
        FirebaseUser fbUser = auth != null ? auth.getCurrentUser() : null;
        if (fbUser == null) {
            onCleanupComplete.run();
            result.postValue(Resource.success("Account cleared locally."));
            return;
        }

        String uid = fbUser.getUid();
        Runnable deleteAuthAccount = () -> fbUser.delete()
                .addOnSuccessListener(unused -> {
                    onCleanupComplete.run();
                    result.postValue(Resource.success("Your PowerGuard account and profile data have been deleted."));
                })
                .addOnFailureListener(e -> result.postValue(Resource.error(mapAuthError(e), null)));

        if (db != null) {
            Map<String, Object> scrubbed = new HashMap<>();
            scrubbed.put("email", "");
            scrubbed.put("firstName", "Deleted");
            scrubbed.put("lastName", "User");
            scrubbed.put("phone", "");
            scrubbed.put("address", "");
            scrubbed.put("fcmToken", "");
            scrubbed.put("status", "INACTIVE");
            scrubbed.put("updatedAt", FirestoreMapper.nowIso());

            db.collection("users").document(uid).set(scrubbed, SetOptions.merge())
                    .addOnCompleteListener(task -> deleteAuthAccount.run());
        } else {
            deleteAuthAccount.run();
        }
    }

    private void syncUserAndEmit(
            @Nullable FirebaseUser fbUser,
            @Nullable AuthModels.RegisterRequest registration,
            @NonNull MutableLiveData<Resource<User>> result
    ) {
        if (fbUser == null) {
            result.postValue(Resource.error("Firebase user unavailable.", null));
            return;
        }

        fbUser.getIdToken(false).addOnCompleteListener(tokenTask -> {
            GetTokenResult tokenResult = tokenTask.isSuccessful() ? tokenTask.getResult() : null;
            String idToken = (tokenResult != null && tokenResult.getToken() != null)
                    ? tokenResult.getToken()
                    : fbUser.getUid();
            Object claimRoleObj = tokenResult != null ? tokenResult.getClaims().get("role") : null;
            String claimRole = claimRoleObj != null ? String.valueOf(claimRoleObj) : null;

            FirebaseFirestore db = FirebaseClientProvider.getFirestore();
            if (db == null) {
                User fallback = buildOfflineFallbackUser(fbUser, claimRole);
                persistSession(idToken, fallback);
                result.postValue(Resource.success(fallback));
                return;
            }

            String uid = fbUser.getUid();
            db.collection("users").document(uid).get().addOnSuccessListener(snapshot -> {
                if (snapshot.exists() && registration == null) {
                    Map<String, Object> data = snapshot.getData();
                    if (data != null) {
                        String status = String.valueOf(data.get("status"));
                        if ("SUSPENDED".equalsIgnoreCase(status) || "INACTIVE".equalsIgnoreCase(status)) {
                            FirebaseAuth auth = FirebaseClientProvider.getAuth();
                            if (auth != null) auth.signOut();
                            sessionManager.clearSession();
                            result.postValue(Resource.error("This account is " + status.toLowerCase(Locale.ROOT) + ". Contact utility support.", null));
                            return;
                        }
                    }
                    Map<String, Object> mergedData = data != null ? new HashMap<>(data) : new HashMap<>();
                    if (!mergedData.containsKey("role") && claimRole != null && !claimRole.isEmpty()) {
                        mergedData.put("role", claimRole);
                    }
                    User baseUser = FirestoreMapper.mapUser(uid, mergedData, fbUser);
                    attachMetersAndFinish(db, uid, idToken, baseUser, result);
                } else {
                    Map<String, Object> newProfile = buildConsumerProfileDoc(fbUser, registration);
                    db.collection("users").document(uid).set(newProfile, SetOptions.merge())
                            .addOnSuccessListener(unused -> {
                                User baseUser = FirestoreMapper.mapUser(uid, newProfile, fbUser);
                                attachMetersAndFinish(db, uid, idToken, baseUser, result);
                            })
                            .addOnFailureListener(e -> {
                                User fallback = FirestoreMapper.mapUser(uid, newProfile, fbUser);
                                persistSession(idToken, fallback);
                                result.postValue(Resource.success(fallback));
                            });
                }
            }).addOnFailureListener(e -> {
                User fallback = buildOfflineFallbackUser(fbUser, claimRole);
                persistSession(idToken, fallback);
                result.postValue(Resource.success(fallback));
            });
        });
    }

    private void attachMetersAndFinish(
            @NonNull FirebaseFirestore db,
            @NonNull String uid,
            @NonNull String idToken,
            @NonNull User baseUser,
            @NonNull MutableLiveData<Resource<User>> result
    ) {
        String fcm = sessionManager.getFcmToken();
        if (fcm != null && !fcm.isEmpty() && !sessionManager.isFcmTokenSynced()) {
            Map<String, Object> fcmUpdate = new HashMap<>();
            fcmUpdate.put("fcmToken", fcm);
            fcmUpdate.put("updatedAt", FirestoreMapper.nowIso());
            db.collection("users").document(uid).set(fcmUpdate, SetOptions.merge())
                    .addOnSuccessListener(unused -> sessionManager.setFcmTokenSynced(true));
        }

        db.collection("meters").whereEqualTo("consumerId", uid).get()
                .addOnSuccessListener(meterSnap -> {
                    List<User.MeterSummary> meters = new ArrayList<>();
                    for (DocumentSnapshot doc : meterSnap.getDocuments()) {
                        meters.add(FirestoreMapper.mapMeterSummary(doc));
                    }
                    User fullUser = FirestoreMapper.attachMetersToConsumerUser(baseUser, meters);
                    persistSession(idToken, fullUser);
                    result.postValue(Resource.success(fullUser));
                })
                .addOnFailureListener(e -> {
                    persistSession(idToken, baseUser);
                    result.postValue(Resource.success(baseUser));
                });
    }

    @NonNull
    private Map<String, Object> buildConsumerProfileDoc(
            @NonNull FirebaseUser fbUser,
            @Nullable AuthModels.RegisterRequest req
    ) {
        Map<String, Object> profile = new HashMap<>();
        profile.put("id", fbUser.getUid());
        profile.put("email", req != null ? req.email.trim().toLowerCase(Locale.ROOT)
                : (fbUser.getEmail() != null ? fbUser.getEmail() : ""));

        String firstName = "PowerGuard";
        String lastName = "User";
        if (req != null) {
            firstName = req.firstName;
            lastName = req.lastName;
        } else if (fbUser.getDisplayName() != null && !fbUser.getDisplayName().trim().isEmpty()) {
            String[] parts = fbUser.getDisplayName().trim().split("\\s+", 2);
            firstName = parts[0];
            lastName = parts.length > 1 ? parts[1] : "User";
        }
        profile.put("firstName", firstName);
        profile.put("lastName", lastName);

        String phone = (req != null && req.phone != null) ? req.phone
                : (fbUser.getPhoneNumber() != null ? fbUser.getPhoneNumber() : "");
        if (!phone.isEmpty()) {
            profile.put("phone", phone);
        }
        if (req != null) {
            profile.put("address", req.address);
            profile.put("city", req.city);
            profile.put("state", req.state);
            profile.put("zipCode", req.zipCode);
        }
        profile.put("role", "CONSUMER");
        profile.put("status", "ACTIVE");
        profile.put("isVerified", fbUser.isEmailVerified() || (fbUser.getPhoneNumber() != null && !fbUser.getPhoneNumber().isEmpty()));
        profile.put("createdAt", FirestoreMapper.nowIso());
        profile.put("updatedAt", FirestoreMapper.nowIso());
        return profile;
    }

    private void persistSession(@NonNull String idToken, @NonNull User user) {
        sessionManager.saveTokens(idToken, user.getId());
        sessionManager.saveUserSummary(
                user.getId() != null ? user.getId() : "",
                user.getEmail(),
                user.getFullName(),
                user.getUserRole()
        );
    }

    @NonNull
    private User buildOfflineFallbackUser(@NonNull FirebaseUser fbUser, @Nullable String claimRole) {
        Map<String, Object> fallbackData = new HashMap<>();
        if (claimRole != null && !claimRole.isEmpty()) {
            fallbackData.put("role", claimRole);
        } else if (fbUser.getUid().equals(sessionManager.getUserId())) {
            fallbackData.put("role", sessionManager.getUserRole().name());
        }
        return FirestoreMapper.mapUser(fbUser.getUid(), fallbackData, fbUser);
    }

    @NonNull
    public static String mapAuthError(@NonNull Exception e) {
        if (e instanceof FirebaseNetworkException) {
            return "Network unavailable. Check your internet connection and try again.";
        }
        if (e instanceof FirebaseTooManyRequestsException) {
            return "Too many attempts or OTP requests. Please wait a few minutes and try again.";
        }
        if (e instanceof FirebaseAuthInvalidUserException) {
            String code = ((FirebaseAuthInvalidUserException) e).getErrorCode();
            if ("ERROR_USER_DISABLED".equals(code)) {
                return "This account has been disabled. Contact utility support.";
            }
            return "Account not found. Check your email address or register a new account.";
        }
        if (e instanceof FirebaseAuthInvalidCredentialsException) {
            String code = ((FirebaseAuthInvalidCredentialsException) e).getErrorCode();
            if ("ERROR_INVALID_VERIFICATION_CODE".equals(code)) {
                return "Invalid OTP code. Please check the 6-digit code and try again.";
            }
            if ("ERROR_SESSION_EXPIRED".equals(code)) {
                return "Verification OTP expired. Please request a new code.";
            }
            if ("ERROR_INVALID_EMAIL".equals(code)) {
                return "Enter a valid email address.";
            }
            return "Invalid email or password.";
        }
        if (e instanceof FirebaseAuthUserCollisionException) {
            return "An account with this email or phone number already exists.";
        }
        if (e instanceof FirebaseAuthRecentLoginRequiredException) {
            return "For security, please sign out and sign in again before completing this action.";
        }
        if (e instanceof FirebaseAuthException) {
            String code = ((FirebaseAuthException) e).getErrorCode();
            if ("ERROR_NETWORK_REQUEST_FAILED".equals(code)) {
                return "Network unavailable. Check your internet connection and try again.";
            }
            if ("ERROR_TOO_MANY_REQUESTS".equals(code) || "ERROR_QUOTA_EXCEEDED".equals(code)) {
                return "Too many OTP requests. Please wait before requesting another code.";
            }
            if ("ERROR_INVALID_PHONE_NUMBER".equals(code)) {
                return "Invalid mobile number. Include a valid country code (e.g. +91).";
            }
            if ("ERROR_OPERATION_NOT_ALLOWED".equals(code)) {
                return "This sign-in provider is not enabled in Firebase Console.";
            }
            if ("ERROR_MISSING_CLIENT_IDENTIFIER".equals(code)
                    || "ERROR_APP_NOT_AUTHORIZED".equals(code)
                    || "ERROR_INVALID_APP_CREDENTIAL".equals(code)) {
                return "Firebase app verification failed. Verify SHA-1/SHA-256 fingerprints in Firebase Console.";
            }
        }
        String msg = e.getLocalizedMessage();
        return msg != null && !msg.trim().isEmpty() ? msg : "Firebase authentication failed.";
    }
}
