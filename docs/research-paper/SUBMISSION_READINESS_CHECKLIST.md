# POWERGUARD AI (2027 Conference Paper) — Submission-Readiness & Consistency Checklist

> **Manuscript Deliverable**: `docs/research-paper/POWERGUARD_AI_IEEE_Conference_Paper_Flutter.docx`  
> **Embedded Figures**: `docs/research-paper/figures/fig1_system_architecture.png`..`fig4_methodology_flowchart.png`

---

## 1. Architecture & Technical Consistency Audit

| Check | Requirement | Status in Revised Manuscript |
| :--- | :--- | :--- |
| Hardware & IoT | ESP32 + PZEM-004T v3.0 + CT coil, Wi-Fi, MQTT or authenticated HTTPS | Consistent across Abstract, Sec. 5, Sec. 6, Sec. 7, Fig. 1 |
| Backend | Node.js + Express.js REST APIs + Firebase Authentication + Cloud Firestore | Consistent across Abstract, Sec. 5, Sec. 8, Fig. 1, Fig. 2 |
| ML Training vs. Serving | Offline exploration/training in Kaggle Notebooks; production runtime inference via standalone Python FastAPI service (Kaggle never used as live runtime) | Explicitly separated in Abstract, Sec. 5, Sec. 10, Sec. 11, Fig. 3 |
| Frontend Migration | Outdated Next.js/MySQL paper references replaced with unified Flutter (`fl_chart`, Android, iOS, Web static build via Vercel) | Implemented in `apps/flutter/` (all 8 modules; verified via CI `flutter analyze`, `flutter test`, `flutter build web --release`); Android/iOS native builds require `flutterfire configure` |
| Non-Accusatory Framing | Anomalies framed strictly as *potential anomalies requiring human inspection*, never proof of electricity theft | Enforced throughout Abstract, Sec. 1, Sec. 10, Sec. 13, Fig. 4 |
| Dataset Provenance | UCI Individual Household Electric Power Consumption (`10.24432/C58K54`) explicitly disclosed as **unlabeled** for theft | Verified against `docs/DATASET_PROVENANCE.md`; benchmark labeled `[SIMULATED UCI BENCHMARK]` |

---

## 2. Missing Implementation Details & Pre-Submission Action Items

Before submitting the `.docx` manuscript to a 2027 international conference, complete and fill in all placeholders marked inside the document:

1. **Author Block & Institutional Details**: Replace `[PLACEHOLDER: First Author Name...]` and faculty advisor contact emails.
2. **Finalize Flutter Paper Claims & Native App Builds**:
   - `apps/flutter/` now implements all 8 modules (`fl_chart`, `firebase_auth`, `cloud_firestore`, `material_ui`, Node.js REST client, non-accusatory anomaly triage) and passes GitHub Actions CI (`flutter analyze`, `flutter test`, `flutter build web --release`). Update `[PROPOSED DESIGN]` tags in `POWERGUARD_AI_IEEE_Conference_Paper_Flutter.docx` (Table I / Sec. 9 / Sec. 14) to `[IMPLEMENTED / CI-VERIFIED WEB + DART]` while keeping native Android/iOS Flutter binary builds clearly distinguished until `flutterfire configure` (`google-services.json` / `GoogleService-Info.plist`) is wired inside `apps/flutter/`.
3. **Complete Table III `[PLACEHOLDER]` Experiments**:
   - **Hardware Bench Calibration (Protocol B)**: Log $\ge 1{,}000$ readings comparing ESP32 + PZEM-004T v3.0 against a calibrated reference power analyzer; report Voltage/Current/Power MAPE.
   - **Labeled Theft Benchmark Confusion Matrix (Protocol A)**: Run full confusion matrix (`TP`, `FP`, `TN`, `FN`), Precision, Recall, F1, and PR-AUC on a labeled benchmark (e.g., SGCC) alongside simulated fault injections.
   - **End-to-End Pipeline Latency (Protocol C)**: Measure P50/P95/P99 timings across `ESP32 -> Node.js -> FastAPI -> Firestore -> Flutter UI`.
   - **Usability Study (Protocol D)**: Conduct ethical pilot usability scoring (e.g., SUS) before claiming user experience or savings improvements.
4. **Target Conference Template Formatting**: Paste final text and embedded figures (`figures/fig1..fig4.png`) into the target conference's two-column IEEEtran / Springer LNCS LaTeX or Word template once a 2027 venue CFP is selected, and verify page limits (typically 6–8 pages). Do **not** state IEEE Xplore indexing before verifying official conference publication terms.
