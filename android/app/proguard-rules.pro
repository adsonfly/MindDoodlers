# ProGuard / R8 keep rules for MindDoodlers: The Broken World (Capacitor 9 + AdMob Next-Gen SDK)

-keepattributes Signature,*Annotation*,InnerClasses,EnclosingMethod,SourceFile,LineNumberTable

# App entry activity
-keep class com.minddoodlers.brokenworld.MainActivity { *; }

# Capacitor core bridge, annotations, WebView JS interface & plugins
-keep class com.getcapacitor.** { *; }
-keep @interface com.getcapacitor.** { *; }
-keep public class * extends com.getcapacitor.Plugin { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# @capacitor-community/admob plugin & WebView Native UI Engine (called during AdMob.load() on startup)
-keep class com.getcapacitor.community.admob.** { *; }
-keep class io.github.webview_native_ui.** { *; }

# Google Mobile Ads Next-Gen SDK, Play Services Ads, UMP Consent & Mediation
-keep class com.google.android.libraries.ads.mobile.sdk.** { *; }
-keep class com.google.android.gms.ads.** { *; }
-keep public class com.google.android.gms.ads.internal.** { *; }
-keep class com.google.android.ump.** { *; }
-keep class com.google.ads.** { *; }

# Jetpack Startup, WorkManager & Room reflection classes used by Mobile Ads initialization providers
-keep class androidx.startup.** { *; }
-keep class * implements androidx.startup.Initializer { *; }
-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }
-keep class * extends androidx.work.Worker { *; }
-keep class * extends androidx.work.ListenableWorker { *; }
-keep class * extends androidx.room.RoomDatabase { <init>(); }

-dontwarn com.google.android.libraries.ads.mobile.sdk.**
-dontwarn com.google.android.gms.ads.**
-dontwarn io.github.webview_native_ui.**
-dontwarn sun.misc.**
