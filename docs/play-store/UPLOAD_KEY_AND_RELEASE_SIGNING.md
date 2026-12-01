# PowerGuard Android Release Signing & Upload Key Recovery

## 1. Release Signing Overview

- **Package Name (`applicationId`)**: `com.powerguard.app`
- **Release Signing Config**: Reads `RELEASE_STORE_FILE`, `RELEASE_STORE_PASSWORD`, `RELEASE_KEY_ALIAS`, and `RELEASE_KEY_PASSWORD` from gitignored `apps/android/local.properties` or CI environment secrets.
- **Upload Key Certificate**:
  - **Alias**: `powerguard`
  - **Algorithm**: RSA 2048-bit
  - **Certificate SHA-256 Digest**: `2E:1D:09:FB:A9:A1:CF:57:B1:B2:1C:EC:7C:31:05:7D:14:27:C7:96:62:8C:96:D7:B6:07:32:80:EE:84:51:21`
- **Google Play App Signing**: Enroll the app in Google Play App Signing when creating the release track so Google holds and serves the app signing key while the local keystore acts strictly as the **Upload Key**.

---

## 2. Production Configuration Rules (`app/build.gradle`)

- Release builds (`minifyEnabled true`, `shrinkResources true`) use ProGuard/R8 rules in `apps/android/app/proguard-rules.pro`.
- `app/src/main/res/xml/network_security_config.xml` sets `cleartextTrafficPermitted="false"` globally; loopback HTTP (`10.0.2.2`, `127.0.0.1`) is isolated to `app/src/debug/res/xml/network_security_config.xml`.
- `POWERGUARD_PROD_API_URL` and `POWERGUARD_PROD_WS_URL` fail Gradle evaluation if they use `http://`, `localhost`, `127.0.0.1`, or `10.0.2.2`.
- Pass incremented `-PVERSION_CODE=<n> -PVERSION_NAME=<x.y.z>` (or update `local.properties` / CI secrets) on every Play Console upload.

---

## 3. Secure Backup Procedure (Upload Key)

1. **Never commit** `*.jks`, `*.keystore`, `local.properties`, `google-services.json`, or key passwords to Git.
2. Back up the upload keystore (`release-signing.jks`) in at least **two** encrypted, access-controlled offline/secret locations:
   - Encrypted organization password manager / secret vault (e.g., 1Password / Bitwarden Vault / GCP Secret Manager binary secret) storing both the `.jks` file and its store/key passwords separately.
   - Encrypted offline USB / hardware backup stored securely by the repository owner.
3. Export the public certificate (safe to store alongside Play Console documentation) before initial upload:
   ```bash
   keytool -export -rfc -keystore release-signing.jks -alias powerguard -file upload_certificate.pem
   ```

---

## 4. Upload Key Loss / Compromise Recovery Procedure

Because Google Play App Signing separates the **Play App Signing Key** from your **Upload Key**, losing the upload key does **not** lock you out of updating `com.powerguard.app`:

1. Generate a fresh 2048-bit RSA or EC upload keystore locally:
   ```bash
   keytool -genkeypair -v -keystore release-signing-new.jks -alias powerguard -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Export its PEM public certificate:
   ```bash
   keytool -export -rfc -keystore release-signing-new.jks -alias powerguard -file new_upload_certificate.pem
   ```
3. In **Google Play Console -> Setup -> App signing -> Request upload key reset**, upload `new_upload_certificate.pem` and await Google Support approval (typically ~2 business days after activation cooldown).
4. Once approved, rotate `RELEASE_STORE_FILE` and passwords in CI / `local.properties`, increment `VERSION_CODE`, and build a fresh signed AAB via `./gradlew bundleRelease`.
