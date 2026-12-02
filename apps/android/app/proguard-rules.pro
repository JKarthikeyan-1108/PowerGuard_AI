# Keep generic type signatures and annotations for Retrofit/Gson/Room
-keepattributes Signature,InnerClasses,EnclosingMethod
-keepattributes *Annotation*
-keepattributes Exceptions

# Retrofit & Gson DTOs
-keep class com.powerguard.app.data.models.** { *; }
-keepclassmembers class com.powerguard.app.data.models.** { *; }
-keepclassmembers class * {
    @com.google.gson.annotations.SerializedName <fields>;
}

# Room Entities & DAOs
-keep class com.powerguard.app.data.local.** { *; }

# Socket.IO / OkHttp
-dontwarn io.socket.**
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**

# MPAndroidChart
-keep class com.github.mikephil.charting.** { *; }
-dontwarn com.github.mikephil.charting.**

# Lottie
-keep class com.airbnb.lottie.** { *; }

# Google Play Services, Firebase & Credential Manager
-keep class com.google.android.gms.** { *; }
-keep class com.google.firebase.** { *; }
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**
