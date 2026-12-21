import type { AndroidFileEntry } from '../src/types/parental.ts';

function sanitizeServerUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return `${parsed.protocol}//${parsed.host}`;
    }
  } catch {
    // Fallback below
  }
  return 'https://your-server-domain.example';
}

export const ANDROID_APK_VERSION = {
  // FONTOS: a versionName az, amit a felhasználó lát (1.0, 1.1, 1.2 ...),
  // a versionCode viszont CSAK NŐHET, különben az Android nem engedi a frissítést.
  // Új kiadásnál: versionCode +1, versionName +0.1.
  versionCode: 20,
  versionName: '1.1',
  notes:
    'Biztonsági javítás: a hívás utáni türelmi idő már csak a telefonálásra szól, a zárolás azonnal visszaáll, ha a gyerek kilép a tárcsázóból, és a kikerült zárolás a képernyőt is újra lezárja. Korábbról: törölt alkalmazás nem kerül vissza a listába. A zárolóképernyő a tableten is a teljes kijelzőt fedi. Új, egyszerűbb verziószámozás. Korábbról: zárolás alatt is lehet telefonálni: a szülő által megadott számok gombként jelennek meg a zárolóképernyőn, és engedélyezhető a telefonáló alkalmazás is. A zárolóképernyő mostantól a teljes kijelzőt fedi (tableten sem marad rés alul). Korábbról: frissítés egy koppintással: az app maga tölti le és indítja a telepítést, böngésző nélkül. Korábbról: őrszem: ha a rendszer leállítja a háttérfigyelést (akkumulátor-kímélés, app bezárása), 15 percenként magától visszaindul. Korábbról: frissítés után az app magától újraindítja a háttérfigyelést, így a képernyőidő mérése és a zárolás nem áll le. Korábbról: megbízhatóbb zárolás: a hívásfelismerés már nem kapcsolhatja ki véletlenül a zárolást, és a zárolóképernyő akkor is újra megjelenik, ha korábban eltűnt. Új diagnosztikai sor a főképernyőn. Korábbról: a szülői szerver címe be van égetve az appba. Korábbról: takarékosabb kapcsolat: kikapcsolt képernyőnél ritkábban kérdezi a szervert (az időkorlát és a tiltás offline is működik). Korábbról: telefonálás mindig engedélyezett (zárolás és esti pihenőidő alatt is), nincs többé dupla figyelmeztetés (csak a piros csík), megszűnt a villogás zárolás közben, a zároló képernyőn nincs PIN-gomb, és beállítható külön hétvégi képernyőidő-keret.',
};

export function generateAndroidProjectFiles(rawServerUrl: string): AndroidFileEntry[] {
  const serverBaseUrl = sanitizeServerUrl(rawServerUrl);
  const wsBaseUrl = serverBaseUrl.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:');

  return [
    {
      path: 'settings.gradle.kts',
      language: 'gradle',
      description: 'Gradle projekt konfiguráció (Play Services függőség nélkül)',
      content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "GyerekZar"
include(":app")
`,
    },
    {
      path: 'gradle.properties',
      language: 'properties',
      description: 'AndroidX és Gradle memória beállítások',
      content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.nonTransitiveRClass=true
`,
    },
    {
      path: 'build.gradle.kts',
      language: 'gradle',
      description: 'Gyökér Gradle build definíció',
      content: `plugins {
    id("com.android.application") version "8.7.2" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.21" apply false
}
`,
    },
    {
      path: 'app/build.gradle.kts',
      language: 'gradle',
      description: 'APK modul konfiguráció — közvetlen Release APK aláíráshoz, Play Store SDK nélkül',
      content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "hu.gyerekzar.parental"
    compileSdk = 35

    defaultConfig {
        applicationId = "hu.gyerekzar.parental"
        minSdk = 24
        targetSdk = 35
        versionCode = ${ANDROID_APK_VERSION.versionCode}
        versionName = "${ANDROID_APK_VERSION.versionName}"

        buildConfigField("String", "SERVER_HTTP_URL", "\\"${serverBaseUrl}\\"")
        buildConfigField("String", "SERVER_WS_URL", "\\"${wsBaseUrl}/ws\\"")
    }

    val keystorePath = System.getenv("KEYSTORE_PATH").orEmpty()
    val hasReleaseKeystore = keystorePath.isNotBlank() && file(keystorePath).exists()

    signingConfigs {
        if (hasReleaseKeystore) {
            create("permanent") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("KEY_ALIAS") ?: ""
                keyPassword = System.getenv("KEY_PASSWORD") ?: ""
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            if (hasReleaseKeystore) {
                signingConfig = signingConfigs.getByName("permanent")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isMinifyEnabled = false
            if (hasReleaseKeystore) {
                signingConfig = signingConfigs.getByName("permanent")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.11.00")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
`,
    },
    {
      path: 'app/proguard-rules.pro',
      language: 'properties',
      description: 'Kódtömörítési szabályok kiadási APK-hoz',
      content: `-keep class hu.gyerekzar.parental.** { *; }
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
`,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      language: 'xml',
      description: 'Engedélyek, Device Admin, AccessibilityService és háttérszinkronizáló szolgáltatás',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />
    <!-- Az app maga tudja elinditani a sajat frissitesenek telepiteset (bongeszo nelkul). -->
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />
    <uses-permission
        android:name="android.permission.PACKAGE_USAGE_STATS"
        tools:ignore="ProtectedPermissions" />

    <application
        android:allowBackup="false"
        android:icon="@android:drawable/ic_lock_lock"
        android:label="GyerekZár"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.Material.Light.NoActionBar"
        android:usesCleartextTraffic="false">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTask">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <activity
            android:name=".LockOverlayActivity"
            android:excludeFromRecents="true"
            android:exported="false"
            android:launchMode="singleTop"
            android:showOnLockScreen="true"
            android:turnScreenOn="true"
            android:taskAffinity="" />

        <receiver
            android:name=".DeviceAdminReceiver"
            android:description="@string/device_admin_desc"
            android:exported="true"
            android:permission="android.permission.BIND_DEVICE_ADMIN">
            <meta-data
                android:name="android.app.device_admin"
                android:resource="@xml/device_admin_policies" />
            <intent-filter>
                <action android:name="android.app.action.DEVICE_ADMIN_ENABLED" />
            </intent-filter>
        </receiver>

        <service
            android:name=".AppBlockerAccessibilityService"
            android:exported="false"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/accessibility_service_config" />
        </service>

        <service
            android:name=".RemoteSyncService"
            android:exported="false"
            android:foregroundServiceType="dataSync" />

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.updates"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/update_file_paths" />
        </provider>

        <receiver
            android:name=".BootReceiver"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.LOCKED_BOOT_COMPLETED" />
                <action android:name="android.intent.action.QUICKBOOT_POWERON" />
                <!-- Frissites utan az Android leallitja az appot: ez inditja ujra. -->
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
        </receiver>
    </application>
</manifest>
`,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      language: 'xml',
      description: 'Magyar nyelvű rendszerleírások',
      content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">GyerekZár</string>
    <string name="device_admin_desc">Szükséges a készülék távoli zárolásához és az illetéktelen eltávolítás elleni védelemhez.</string>
    <string name="accessibility_service_desc">Figyeli az elindított alkalmazásokat a szülői szűrés és napi képernyőidő-limit betartatásához.</string>
</resources>
`,
    },
    {
      path: 'app/src/main/res/xml/device_admin_policies.xml',
      language: 'xml',
      description: 'DevicePolicyManager jogosultság (azonnali képernyőzárolás)',
      content: `<?xml version="1.0" encoding="utf-8"?>
<device-admin xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-policies>
        <force-lock />
    </uses-policies>
</device-admin>
`,
    },
    {
      path: 'app/src/main/res/xml/update_file_paths.xml',
      language: 'xml',
      description: 'FileProvider útvonal a letöltött frissítéshez (saját telepítő indításához)',
      content: `<?xml version="1.0" encoding="utf-8"?>
<paths>
    <cache-path name="updates" path="updates/" />
</paths>
`,
    },
    {
      path: 'app/src/main/res/xml/accessibility_service_config.xml',
      language: 'xml',
      description: 'AccessibilityService figyelési szabályzat előtér-alkalmazásokhoz',
      content: `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged|typeWindowsChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagDefault|flagRetrieveInteractiveWindows"
    android:canRetrieveWindowContent="true"
    android:description="@string/accessibility_service_desc"
    android:notificationTimeout="80" />
`,
    },
    {
      path: 'app/src/main/java/hu/gyerekzar/parental/PolicyModels.kt',
      language: 'kotlin',
      description: 'Többeszközös szabályzatmodellek, párosító kód tárolás és szűrőlogika',
      content: `package hu.gyerekzar.parental

import android.content.Context
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class AppRuleItem(
    val packageName: String,
    val appName: String,
    val status: String, // "allowed" | "blocked" | "limited"
    val dailyLimitMinutes: Int,
    val usedMinutesToday: Int
)

/** Zárolás alatt is hívható szám, gombként a zárolóképernyőn. */
data class EmergencyContactItem(
    val label: String,
    val phone: String
)

data class ParentalPolicy(
    val deviceId: String = "",
    val deviceName: String = "Nincs párosítva",
    val childName: String = "",
    val paired: Boolean = false,
    val isRemoteLocked: Boolean = false,
    val lockUntilMs: Long = 0L,
    val lockReason: String = "A készülék zárolva van a szülő által.",
    val dailyLimitMinutes: Int = 120,
    val usedTodayMinutes: Int = 0,
    val weekendLimitEnabled: Boolean = false,
    val weekendDailyLimitMinutes: Int = 0,
    val bedtimeEnabled: Boolean = true,
    val bedtimeStart: String = "21:00",
    val bedtimeEnd: String = "07:00",
    val emergencyContacts: List<EmergencyContactItem> = emptyList(),
    val allowDialerWhenLocked: Boolean = false,
    val apps: List<AppRuleItem> = emptyList()
) {
    /** A mai napra érvényes keret: hétvégén a külön hétvégi keret, ha be van kapcsolva. */
    fun effectiveDailyLimitMinutes(): Int {
        val dow = Calendar.getInstance().get(Calendar.DAY_OF_WEEK)
        val isWeekend = dow == Calendar.SATURDAY || dow == Calendar.SUNDAY
        return if (isWeekend && weekendLimitEnabled && weekendDailyLimitMinutes > 0) {
            weekendDailyLimitMinutes
        } else {
            dailyLimitMinutes
        }
    }

    fun isDeviceBlockedNow(): String? {
        if (deviceId.isBlank()) return null
        val now = System.currentTimeMillis()
        if (isRemoteLocked && (lockUntilMs == 0L || now < lockUntilMs)) {
            return lockReason
        }
        val todayLimit = effectiveDailyLimitMinutes()
        if (usedTodayMinutes >= todayLimit) {
            return "A napi \$todayLimit perces képernyőidő-keret elfogyott."
        }
        if (bedtimeEnabled && isInBedtimeWindow()) {
            return "Esti pihenőidő aktív (\$bedtimeStart – \$bedtimeEnd)."
        }
        return null
    }

    fun isPackageBlocked(packageName: String): String? {
        if (deviceId.isBlank()) return null
        val pkg = packageName.lowercase().trim()
        if (pkg.isEmpty() || PolicyRepository.isAlwaysAllowedPackage(pkg)) {
            return null
        }

        val deviceReason = isDeviceBlockedNow()
        if (deviceReason != null) return deviceReason

        val candidates = PolicyRepository.expandPackageAliases(pkg)
        val rule = apps.find { candidates.contains(it.packageName.lowercase().trim()) } ?: return null
        return when (rule.status) {
            "blocked" -> "A szülő letiltotta a(z) \${rule.appName} alkalmazást."
            "limited" -> if (rule.usedMinutesToday >= rule.dailyLimitMinutes) {
                "A(z) \${rule.appName} napi \${rule.dailyLimitMinutes} perces limitje lejárt."
            } else null
            else -> null
        }
    }

    private fun isInBedtimeWindow(): Boolean {
        val s = bedtimeStart.split(":").mapNotNull { it.toIntOrNull() }
        val e = bedtimeEnd.split(":").mapNotNull { it.toIntOrNull() }
        if (s.size != 2 || e.size != 2) return false
        val cal = Calendar.getInstance()
        val nowMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
        val startMin = s[0] * 60 + s[1]
        val endMin = e[0] * 60 + e[1]
        return if (startMin <= endMin) {
            nowMin in startMin until endMin
        } else {
            nowMin >= startMin || nowMin < endMin
        }
    }
}

object PolicyRepository {
    private const val PREFS = "gyerekzar_policy_prefs"
    private const val KEY_JSON = "cached_policy_json"
    private const val KEY_PAIRING_CODE = "pairing_code"
    private const val KEY_SERVER_URL = "server_http_url"
    private const val KEY_LAST_SYNC_MS = "last_sync_ms"
    private const val KEY_LOCAL_USAGE_DAY = "local_usage_day"

    fun expandPackageAliases(pkg: String): Set<String> {
        return when (pkg) {
            "com.facebook.lite" -> setOf(pkg, "com.facebook.katana")
            "com.facebook.mlite" -> setOf(pkg, "com.facebook.orca")
            "com.ss.android.ugc.trill", "com.zhiliaoapp.musically.go" -> setOf(pkg, "com.zhiliaoapp.musically")
            "com.instagram.lite" -> setOf(pkg, "com.instagram.android")
            "com.google.android.apps.youtube.kids" -> setOf(pkg, "com.google.android.youtube")
            else -> setOf(pkg)
        }
    }

    /**
     * Soha nem blokkolható alkalmazások: telefonálás (hívásindítás és -fogadás),
     * névjegyek, SOS-hívás, valamint a rendszer saját felületei.
     * Ez akkor is érvényes, ha a telefon egyébként zárolva van vagy esti pihenőidő van.
     */
    fun isAlwaysAllowedPackage(packageName: String): Boolean {
        val pkg = packageName.lowercase().trim()
        if (pkg.isEmpty()) return true
        if (pkg.startsWith("hu.gyerekzar.parental")) return true
        if (pkg == "android" || pkg == "com.android.systemui" || pkg == "com.android.settings") return true
        // Gyártófüggetlen telefon/hívás felületek
        if (
            pkg.contains("dialer") ||
            pkg.contains("telecom") ||
            pkg.contains("incallui") ||
            pkg.contains("callui") ||
            pkg.contains("emergency") ||
            pkg.contains("contacts") ||
            pkg.endsWith(".phone") ||
            pkg.contains(".phone.") ||
            pkg.contains("telephony")
        ) {
            return true
        }
        return false
    }

    /** Aktív (csörgő vagy folyamatban lévő) hívás - ilyenkor semmit nem zárolunk. */
    @Volatile
    var lastForegroundPackage: String? = null

    private val CALL_APP_HINTS = listOf(
        "whatsapp", "messenger", "viber", "telegram", "signal",
        "skype", "zoom", "teams", "meet", "duo", "dialer", "incallui", "phone"
    )

    fun audioModeName(context: Context): String {
        return runCatching {
            val am = context.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
            when (am.mode) {
                android.media.AudioManager.MODE_NORMAL -> "NORMAL"
                android.media.AudioManager.MODE_IN_CALL -> "IN_CALL"
                android.media.AudioManager.MODE_IN_COMMUNICATION -> "IN_COMM"
                android.media.AudioManager.MODE_RINGTONE -> "RINGTONE"
                else -> "egyeb(\${am.mode})"
            }
        }.getOrDefault("?")
    }

    /** Hívásindítás utáni türelmi idő: ennyi ideig nem zárolunk vissza. */
    @Volatile
    var callGraceUntilMs: Long = 0L

    /** Rövid ablak a tárcsázó megnyitására, amíg még nem az van előtérben. */
    @Volatile
    var callOpenUntilMs: Long = 0L

    fun startCallGrace(seconds: Int = 90) {
        val now = System.currentTimeMillis()
        callOpenUntilMs = now + 6_000L
        callGraceUntilMs = now + seconds * 1000L
    }

    fun clearCallGrace() {
        callOpenUntilMs = 0L
        callGraceUntilMs = 0L
    }

    /** Telefonáló/névjegy app csomagneve? */
    fun isDialerPackage(pkg: String?): Boolean {
        val p = pkg?.lowercase()?.trim().orEmpty()
        if (p.isEmpty()) return false
        return p.contains("dialer") || p.contains("incallui") || p.contains("telecom") ||
            p.contains("contacts") || p.endsWith(".phone") || p.contains("com.android.server.telecom")
    }

    /**
     * Ne avatkozzunk be: hívás van, most indítottunk hívást, vagy a szülő engedte
     * a telefonáló appot zárolás alatt, és épp az van előtérben.
     */
    fun isCallExempt(context: Context): Boolean {
        if (isCallActive(context)) return true
        val now = System.currentTimeMillis()
        // Pár másodperc, amíg a tárcsázó el tud indulni.
        if (now < callOpenUntilMs) return true
        val fg = lastForegroundPackage?.lowercase()?.trim().orEmpty()
        val fgIsDialer = isDialerPackage(fg)
        if (now < callGraceUntilMs) {
            // A türelmi idő CSAK a telefonálásra szól. Ha a gyerek kilép a tárcsázóból
            // bármi másba, a zárolás azonnal visszaáll.
            if (fgIsDialer) return true
            clearCallGrace()
            return false
        }
        if (currentPolicy.allowDialerWhenLocked && fgIsDialer) return true
        return false
    }

    fun isCallActive(context: Context): Boolean {
        return runCatching {
            val am = context.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
            when (am.mode) {
                // Valodi telefonhivas (es a csorges): ilyenkor semmit nem zarolunk.
                android.media.AudioManager.MODE_IN_CALL,
                android.media.AudioManager.MODE_RINGTONE -> true
                // Internetes hivas. Csak akkor szamit hivasnak, ha tenyleg hivasra
                // kepes app van eloterben. Nelkule egy "beragadt" hangmod (zenelejatszo,
                // hangasszisztens) az egesz zarolast kikapcsolna.
                android.media.AudioManager.MODE_IN_COMMUNICATION -> {
                    val fg = lastForegroundPackage?.lowercase()?.trim().orEmpty()
                    fg.isNotEmpty() && CALL_APP_HINTS.any { fg.contains(it) }
                }
                else -> false
            }
        }.getOrDefault(false)
    }

    fun isIgnoredForegroundPackage(pkg: String): Boolean {
        val lower = pkg.lowercase().trim()
        if (lower.isEmpty()) return true
        return lower == "android" ||
            lower == "com.android.systemui" ||
            lower.contains("inputmethod") ||
            lower.contains("honeyboard") ||
            lower.contains("swiftkey") ||
            lower.contains("gboard") ||
            lower.endsWith(".latinime")
    }

    private fun todayDateKey(): String =
        SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    @Volatile
    var currentPolicy: ParentalPolicy = ParentalPolicy()
        private set

    @Volatile
    var activeForegroundPackage: String? = null

    @Volatile
    var activeForegroundUpdatedMs: Long = 0L

    @Volatile
    var lastSyncTimestampMs: Long = 0L
        private set

    @Volatile
    var lastSyncError: String? = null

    @Volatile
    var mainActivityVisible: Boolean = false

    @Volatile
    var lastOverlayError: String? = null

    fun normalizeServerOrigin(rawUrl: String): String? {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty()) return null
        val withScheme = if (trimmed.startsWith("http://", true) || trimmed.startsWith("https://", true)) {
            trimmed
        } else {
            "https://$trimmed"
        }
        return runCatching {
            val uri = java.net.URI(withScheme)
            val scheme = uri.scheme?.lowercase() ?: return null
            if (scheme != "http" && scheme != "https") return null
            val host = uri.host ?: return null
            val portPart = if (uri.port != -1) ":\${uri.port}" else ""
            "$scheme://$host$portPart"
        }.getOrNull()
    }

    fun getServerHttpUrl(@Suppress("UNUSED_PARAMETER") context: Context): String {
        // A szulői szerver cime az APK-ba van egetve, a keszuleken nem modosithato.
        return normalizeServerOrigin(BuildConfig.SERVER_HTTP_URL) ?: BuildConfig.SERVER_HTTP_URL.trimEnd('/')
    }

    fun getServerWsUrl(context: Context): String {
        val http = getServerHttpUrl(context)
        return when {
            http.startsWith("https://") -> "wss://" + http.removePrefix("https://") + "/ws"
            http.startsWith("http://") -> "ws://" + http.removePrefix("http://") + "/ws"
            else -> BuildConfig.SERVER_WS_URL
        }
    }

    fun setServerHttpUrl(context: Context, rawUrl: String) {
        val clean = normalizeServerOrigin(rawUrl) ?: rawUrl.trim().trimEnd('/')
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SERVER_URL, clean)
            .apply()
    }

    fun getPairingCode(context: Context): String? {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY_PAIRING_CODE, null)
    }

    fun setPairingCode(context: Context, code: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_PAIRING_CODE, code.trim())
            .apply()
    }

    fun load(context: Context): ParentalPolicy {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        lastSyncTimestampMs = prefs.getLong(KEY_LAST_SYNC_MS, 0L)
        val raw = prefs.getString(KEY_JSON, null) ?: return currentPolicy
        runCatching {
            currentPolicy = parseDeviceJson(JSONObject(raw))
        }
        return currentPolicy
    }

    fun updateFromFamilyPayload(context: Context, familyPayload: JSONObject): ParentalPolicy? {
        val pairingCode = getPairingCode(context) ?: return null
        val devicesArr = familyPayload.optJSONArray("devices") ?: return null
        for (i in 0 until devicesArr.length()) {
            val dev = devicesArr.getJSONObject(i)
            if (dev.optString("pairingCode") == pairingCode) {
                return updateFromDeviceJson(context, dev.toString())
            }
        }
        return null
    }

    fun updateFromDeviceJson(context: Context, rawJson: String): ParentalPolicy {
        val parsed = parseDeviceJson(JSONObject(rawJson))
        val now = System.currentTimeMillis()
        currentPolicy = parsed
        lastSyncTimestampMs = now
        lastSyncError = null
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_JSON, rawJson)
            .putLong(KEY_LAST_SYNC_MS, now)
            .putString(KEY_LOCAL_USAGE_DAY, todayDateKey())
            .apply()
        return parsed
    }

    fun incrementLocalUsageOffline(context: Context, packageName: String?): ParentalPolicy {
        if (currentPolicy.deviceId.isBlank()) {
            load(context)
        }
        val policy = currentPolicy
        if (policy.deviceId.isBlank()) return policy

        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val today = todayDateKey()
        val prevDay = prefs.getString(KEY_LOCAL_USAGE_DAY, null)
        val isNewDay = prevDay != null && prevDay != today

        val candidates = packageName
            ?.trim()
            ?.lowercase()
            ?.takeIf { it.isNotEmpty() }
            ?.let { expandPackageAliases(it) }
            ?: emptySet()

        val updatedApps = policy.apps.map { rule ->
            val baseUsed = if (isNewDay) 0 else rule.usedMinutesToday
            val matched = candidates.isNotEmpty() && candidates.contains(rule.packageName.lowercase().trim())
            rule.copy(usedMinutesToday = if (matched) (baseUsed + 1).coerceAtMost(1440) else baseUsed)
        }

        val baseTotal = if (isNewDay) 0 else policy.usedTodayMinutes
        val updatedPolicy = policy.copy(
            usedTodayMinutes = (baseTotal + 1).coerceAtMost(1440),
            apps = updatedApps
        )
        currentPolicy = updatedPolicy

        // Persist updated counters inside cached JSON so offline limits survive reboot
        runCatching {
            val raw = prefs.getString(KEY_JSON, null)
            if (raw != null) {
                val root = JSONObject(raw)
                val schedule = root.optJSONObject("schedule") ?: JSONObject().also { root.put("schedule", it) }
                schedule.put("usedScreenTimeTodayMinutes", updatedPolicy.usedTodayMinutes)
                val appsArr = root.optJSONArray("apps")
                if (appsArr != null) {
                    for (i in 0 until appsArr.length()) {
                        val item = appsArr.getJSONObject(i)
                        val itemPkg = item.optString("packageName").lowercase().trim()
                        val updatedItem = updatedApps.find { it.packageName.lowercase().trim() == itemPkg }
                        if (updatedItem != null) {
                            item.put("usedMinutesToday", updatedItem.usedMinutesToday)
                        }
                    }
                }
                prefs.edit()
                    .putString(KEY_JSON, root.toString())
                    .putString(KEY_LOCAL_USAGE_DAY, today)
                    .apply()
            } else {
                prefs.edit().putString(KEY_LOCAL_USAGE_DAY, today).apply()
            }
        }

        return updatedPolicy
    }

    private fun parseDeviceJson(root: JSONObject): ParentalPolicy {
        val schedule = root.optJSONObject("schedule") ?: JSONObject()
        val remoteLock = root.optJSONObject("remoteLock") ?: JSONObject()
        val appsArr = root.optJSONArray("apps")
        val apps = mutableListOf<AppRuleItem>()
        if (appsArr != null) {
            for (i in 0 until appsArr.length()) {
                val item = appsArr.getJSONObject(i)
                apps.add(
                    AppRuleItem(
                        packageName = item.optString("packageName"),
                        appName = item.optString("appName"),
                        status = item.optString("status", "allowed"),
                        dailyLimitMinutes = item.optInt("dailyLimitMinutes", 0),
                        usedMinutesToday = item.optInt("usedMinutesToday", 0)
                    )
                )
            }
        }
        val contacts = mutableListOf<EmergencyContactItem>()
        val contactsArr = schedule.optJSONArray("emergencyContacts")
        if (contactsArr != null) {
            for (i in 0 until contactsArr.length()) {
                val item = contactsArr.optJSONObject(i) ?: continue
                val label = item.optString("label").trim()
                val phone = item.optString("phone").trim()
                if (label.isNotEmpty() && phone.length >= 3) {
                    contacts.add(EmergencyContactItem(label, phone))
                }
            }
        }
        return ParentalPolicy(
            deviceId = root.optString("id", ""),
            deviceName = root.optString("deviceName", "Gyerek telefon"),
            childName = root.optString("childName", ""),
            paired = root.optBoolean("paired", false),
            isRemoteLocked = remoteLock.optBoolean("isLocked", false),
            lockUntilMs = remoteLock.optLong("lockUntil", 0L),
            lockReason = remoteLock.optString("reason", "Szülői távoli zárolás aktív."),
            dailyLimitMinutes = schedule.optInt("dailyScreenTimeLimitMinutes", 120),
            usedTodayMinutes = schedule.optInt("usedScreenTimeTodayMinutes", 0),
            weekendLimitEnabled = schedule.optBoolean("weekendLimitEnabled", false),
            weekendDailyLimitMinutes = schedule.optInt("weekendDailyScreenTimeLimitMinutes", 0),
            bedtimeEnabled = schedule.optBoolean("bedtimeEnabled", true),
            bedtimeStart = schedule.optString("bedtimeStart", "21:00"),
            bedtimeEnd = schedule.optString("bedtimeEnd", "07:00"),
            emergencyContacts = contacts,
            allowDialerWhenLocked = schedule.optBoolean("allowDialerWhenLocked", false),
            apps = apps
        )
    }
}
`,
    },
    {
      path: 'app/src/main/java/hu/gyerekzar/parental/DeviceAdminReceiver.kt',
      language: 'kotlin',
      description: 'Android DevicePolicyManager vevő — hardveres zárolás aktiválása',
      content: `package hu.gyerekzar.parental

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent

class DeviceAdminReceiver : android.app.admin.DeviceAdminReceiver() {
    companion object {
        fun componentName(context: Context): ComponentName =
            ComponentName(context, DeviceAdminReceiver::class.java)

        fun isActive(context: Context): Boolean {
            val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            return dpm.isAdminActive(componentName(context))
        }

        fun lockScreenNow(context: Context) {
            val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            if (dpm.isAdminActive(componentName(context))) {
                dpm.lockNow()
            }
        }
    }

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        return "A GyerekZár adminisztrátori jogának visszavonásához szülői jóváhagyás szükséges."
    }
}
`,
    },
    {
      path: 'app/src/main/java/hu/gyerekzar/parental/AppBlockerAccessibilityService.kt',
      language: 'kotlin',
      description: 'Valós idejű alkalmazásszűrő és képernyőidő-felügyelő AccessibilityService',
      content: `package hu.gyerekzar.parental

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent

class AppBlockerAccessibilityService : AccessibilityService() {

    companion object {
        @Volatile
        var instance: AppBlockerAccessibilityService? = null
            private set
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var lastTriggerPkg: String = ""
    private var lastTriggerMs: Long = 0L

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        PolicyRepository.load(this)
    }

    override fun onUnbind(intent: Intent?): Boolean {
        if (instance === this) instance = null
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        mainHandler.removeCallbacksAndMessages(null)
        super.onDestroy()
    }

    fun kickToHomeAndLock(reason: String, blockedPkg: String?) {
        mainHandler.post {
            runCatching { performGlobalAction(GLOBAL_ACTION_HOME) }
            val lockIntent = Intent(this, LockOverlayActivity::class.java).apply {
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
                putExtra("BLOCK_REASON", reason)
                if (blockedPkg != null) putExtra("BLOCKED_PACKAGE", blockedPkg)
            }
            mainHandler.postDelayed({
                runCatching { startActivity(lockIntent) }
            }, 120L)
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val type = event.eventType
        if (
            type != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
            type != AccessibilityEvent.TYPE_WINDOWS_CHANGED
        ) {
            return
        }

        val eventPkg = event.packageName?.toString()?.trim().orEmpty()
        val rootPkg = runCatching { rootInActiveWindow?.packageName?.toString()?.trim() }.getOrNull().orEmpty()
        val pkg = if (eventPkg.isNotEmpty() && !PolicyRepository.isIgnoredForegroundPackage(eventPkg)) {
            eventPkg
        } else {
            rootPkg
        }
        if (pkg.isEmpty() || PolicyRepository.isIgnoredForegroundPackage(pkg)) return

        // A hívásfelismeréshez tudnunk kell, mi van épp előtérben.
        PolicyRepository.lastForegroundPackage = pkg

        // Hívás közben (bejövő csörgés is) nem avatkozunk be, hogy lehessen telefonálni.
        if (PolicyRepository.isCallExempt(this)) return

        PolicyRepository.activeForegroundPackage = pkg
        PolicyRepository.activeForegroundUpdatedMs = System.currentTimeMillis()

        if (PolicyRepository.currentPolicy.deviceId.isBlank()) {
            PolicyRepository.load(this)
        }
        val policy = PolicyRepository.currentPolicy
        val blockReason = policy.isPackageBlocked(pkg) ?: return

        val now = System.currentTimeMillis()
        if (pkg == lastTriggerPkg && now - lastTriggerMs < 650L) {
            return
        }
        lastTriggerPkg = pkg
        lastTriggerMs = now

        kickToHomeAndLock(blockReason, pkg)
    }

    override fun onInterrupt() {
        // Nincs megszakítási teendő
    }
}
`,
    },
    {
      path: 'app/src/main/java/hu/gyerekzar/parental/RemoteSyncService.kt',
      language: 'kotlin',
      description: 'WebSocket + REST háttérszolgáltatás, előtér-figyelő és használatiidő-szinkron',
      content: `package hu.gyerekzar.parental

import android.app.AlarmManager
import android.app.AppOpsManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import androidx.core.app.NotificationCompat
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.Process
import android.os.SystemClock
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import kotlinx.coroutines.*
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit

class RemoteSyncService : Service() {
    companion object {
        const val ACTION_SYNC_NOW = "hu.gyerekzar.parental.SYNC_NOW"
        const val ACTION_TEST_WARNING = "hu.gyerekzar.parental.TEST_WARNING"
        const val ACTION_HIDE_BLOCK_OVERLAY = "hu.gyerekzar.parental.HIDE_BLOCK_OVERLAY"
        private const val LOCK_NOTIFICATION_ID = 3004
    }

    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())
    private val client = OkHttpClient.Builder()
        .pingInterval(25, TimeUnit.SECONDS)
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(10, TimeUnit.SECONDS)
        .build()
    private var webSocket: WebSocket? = null
    @Volatile
    private var wsGeneration: Int = 0
    private var lastWasLocked = false
    private var lastWatchdogTriggerMs = 0L
    private var lastKnownForegroundPkg: String? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private var activeWarningView: View? = null
    private var activeBlockOverlay: View? = null
    private var activeBlockReasonView: TextView? = null
    private var activeBlockIsDeviceLock = false
    private var pendingDeviceLockRunnable: Runnable? = null
    private val shownWarningsToday = mutableSetOf<String>()
    private var lastNotifiedVersionCode: Int = 0

    override fun onCreate() {
        super.onCreate()
        PolicyRepository.load(this)
        startForegroundNotification()
        connectWebSocket()
        startPolicyPollLoop()
        startForegroundWatchdogLoop()
        startUsageTickLoop()
        startUpdateCheckLoop()
        BootReceiver.scheduleKeepAlive(this, 15 * 60 * 1000L)
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // A gyerek "elhuzta" az appot a futo alkalmazasok kozul: azonnal visszajovunk.
        BootReceiver.scheduleKeepAlive(this, 2_000L)
        super.onTaskRemoved(rootIntent)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_SYNC_NOW -> {
                scope.launch {
                    fetchPolicyOnce()
                    sendHeartbeatNow(0, detectForegroundPackage())
                    webSocket?.cancel()
                    connectWebSocket()
                }
            }
            ACTION_TEST_WARNING -> {
                showWarningAlert("Teszt figyelmeztetés! 1 perc maradt a napi limitből.", forceNotification = true)
            }
            ACTION_HIDE_BLOCK_OVERLAY -> {
                removeBlockOverlay()
            }
        }
        return START_STICKY
    }

    private fun startForegroundNotification() {
        val channelId = "gyerekzar_sync_quiet"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "Háttérszolgáltatás (halkan)",
                NotificationManager.IMPORTANCE_MIN
            ).apply {
                setShowBadge(false)
                enableLights(false)
                enableVibration(false)
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
        val notification = NotificationCompat.Builder(this, channelId)
            .setContentTitle("GyerekZár")
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setSilent(true)
            .setShowWhen(false)
            .build()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(1001, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        } else {
            startForeground(1001, notification)
        }
    }

    private fun connectWebSocket() {
        val code = PolicyRepository.getPairingCode(this)?.trim().orEmpty()
        if (code.length != 6) {
            return
        }
        val myGen = ++wsGeneration
        webSocket?.cancel()
        val baseWsUrl = PolicyRepository.getServerWsUrl(this)
        val wsUrl = "\$baseWsUrl?pairingCode=\$code"
        val request = Request.Builder().url(wsUrl).build()
        webSocket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onMessage(ws: WebSocket, text: String) {
                if (myGen != wsGeneration) return
                runCatching {
                    val envelope = JSONObject(text)
                    val payload = envelope.optJSONObject("payload") ?: return
                    val updated = PolicyRepository.updateFromFamilyPayload(
                        this@RemoteSyncService,
                        payload
                    ) ?: return
                    enforceLockIfNeeded(updated)
                }
            }

            override fun onFailure(ws: WebSocket, t: Throwable, response: Response?) {
                if (myGen != wsGeneration) return
                val codeHttp = response?.code ?: 0
                PolicyRepository.lastSyncError = t.localizedMessage ?: "WebSocket hiba"
                val waitMs = if (codeHttp == 401 || codeHttp == 404) 15_000L else 5_000L
                scope.launch {
                    delay(waitMs)
                    if (myGen == wsGeneration) {
                        connectWebSocket()
                    }
                }
            }
        })
    }

    private fun canPostNotifications(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    private fun enforceLockIfNeeded(policy: ParentalPolicy) {
        val lockReason = policy.isDeviceBlockedNow()
        val lockedNow = lockReason != null
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager

        // FONTOS: előbb frissítjük, mi van előtérben, és csak utána döntünk a
        // hívás-kivételről. Különben egy régi "tárcsázó" érték örökre nyitva
        // tarthatná a zárolást.
        if (pm.isInteractive) {
            val fgNow = detectForegroundPackage()
            if (!fgNow.isNullOrBlank()) {
                PolicyRepository.lastForegroundPackage = fgNow
            }
        }

        // Telefonálás közben semmit nem zárolunk: a hívás mindig mehet.
        if (PolicyRepository.isCallExempt(this)) {
            cancelPendingDeviceLock()
            removeBlockOverlay()
            return
        }

        if (lockedNow && !lastWasLocked) {
            val reasonText = lockReason!!
            if (!PolicyRepository.mainActivityVisible) {
                // Csak egyféle zároló felület jelenjen meg, különben villog.
                if (Settings.canDrawOverlays(this)) {
                    showFullScreenBlockOverlay(reasonText, isDeviceLock = true)
                } else {
                    launchLockOverlay(reasonText, null)
                }
            }
            cancelPendingDeviceLock()
            val lockTask = Runnable {
                pendingDeviceLockRunnable = null
                if (
                    PolicyRepository.currentPolicy.isDeviceBlockedNow() != null &&
                    !PolicyRepository.isCallExempt(this)
                ) {
                    DeviceAdminReceiver.lockScreenNow(this)
                }
            }
            pendingDeviceLockRunnable = lockTask
            mainHandler.postDelayed(lockTask, 2_500L)
        } else if (lockedNow && lastWasLocked) {
            if (pm.isInteractive && !PolicyRepository.mainActivityVisible) {
                showFullScreenBlockOverlay(lockReason!!, isDeviceLock = true)
                // Ha a gyerek kikerülte a zárolást (pl. HOME gomb), zárjuk újra a
                // képernyőt is, ne csak az ablakot tegyük vissza.
                if (pendingDeviceLockRunnable == null) {
                    val relock = Runnable {
                        pendingDeviceLockRunnable = null
                        if (
                            PolicyRepository.currentPolicy.isDeviceBlockedNow() != null &&
                            !PolicyRepository.isCallExempt(this)
                        ) {
                            DeviceAdminReceiver.lockScreenNow(this)
                        }
                    }
                    pendingDeviceLockRunnable = relock
                    mainHandler.postDelayed(relock, 2_500L)
                }
            }
        } else if (!lockedNow && lastWasLocked) {
            cancelPendingDeviceLock()
            cancelLockNotification()
            if (activeBlockIsDeviceLock) {
                removeBlockOverlay()
            }
        }
        lastWasLocked = lockedNow
        if (!lockedNow && pm.isInteractive) {
            checkRemainingTimeWarnings(policy)
        }
        if (pm.isInteractive) {
            checkForegroundBlockNow(policy)
        }
    }

    private fun cancelPendingDeviceLock() {
        pendingDeviceLockRunnable?.let { mainHandler.removeCallbacks(it) }
        pendingDeviceLockRunnable = null
    }

    private fun cancelLockNotification() {
        runCatching {
            getSystemService(NotificationManager::class.java).cancel(LOCK_NOTIFICATION_ID)
        }
    }

    private fun checkRemainingTimeWarnings(policy: ParentalPolicy) {
        if (policy.deviceId.isBlank()) return
        val canOverlay = Settings.canDrawOverlays(this)
        val canNotify = canPostNotifications()
        if (!canOverlay && !canNotify) return

        val dayKey = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

        val todayLimit = policy.effectiveDailyLimitMinutes()
        val totalRemaining = todayLimit - policy.usedTodayMinutes
        if (totalRemaining > 5) {
            shownWarningsToday.remove("\$dayKey:total:5")
            shownWarningsToday.remove("\$dayKey:total:1")
        } else if (todayLimit > 0 && totalRemaining in 1..5) {
            val bucket = if (totalRemaining == 1) 1 else 5
            val key = "\$dayKey:total:\$bucket"
            if (shownWarningsToday.add(key)) {
                val msg = if (totalRemaining == 1) {
                    "Figyelem! 1 perc maradt a napi képernyőidőből!"
                } else {
                    "Figyelem! \$totalRemaining perc maradt a napi képernyőidőből!"
                }
                showWarningAlert(msg, forceNotification = !canOverlay)
                return
            }
        }

        val fgPkg = detectForegroundPackage() ?: return
        val candidates = PolicyRepository.expandPackageAliases(fgPkg.lowercase().trim())
        val rule = policy.apps.find {
            it.status == "limited" &&
                it.dailyLimitMinutes > 0 &&
                candidates.contains(it.packageName.lowercase().trim())
        } ?: return
        val appRemaining = rule.dailyLimitMinutes - rule.usedMinutesToday
        if (appRemaining > 5) {
            shownWarningsToday.remove("\$dayKey:app:\${rule.packageName}:5")
            shownWarningsToday.remove("\$dayKey:app:\${rule.packageName}:1")
        } else if (appRemaining in 1..5) {
            val bucket = if (appRemaining == 1) 1 else 5
            val key = "\$dayKey:app:\${rule.packageName}:\$bucket"
            if (shownWarningsToday.add(key)) {
                val msg = if (appRemaining == 1) {
                    "Figyelem! 1 perc maradt: \${rule.appName}"
                } else {
                    "Figyelem! \$appRemaining perc maradt: \${rule.appName}"
                }
                showWarningAlert(msg, forceNotification = !canOverlay)
            }
        }
    }

    private fun showWarningAlert(message: String, @Suppress("UNUSED_PARAMETER") forceNotification: Boolean = false) {
        // Csak EGY figyelmeztetés jelenjen meg: ha van overlay engedély, a piros csík elég.
        // Értesítést csak akkor küldünk, ha a piros csíkot nem tudjuk kirajzolni.
        if (Settings.canDrawOverlays(this)) {
            showTopWarningBanner(message)
            return
        }
        if (canPostNotifications()) {
            postWarningNotification(message)
        }
    }

    private fun postWarningNotification(message: String) {
        runCatching {
            val channelId = "gyerekzar_warnings"
            val nm = getSystemService(NotificationManager::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                nm.createNotificationChannel(
                    NotificationChannel(
                        channelId,
                        "GyerekZár időkorlát figyelmeztetések",
                        NotificationManager.IMPORTANCE_HIGH
                    ).apply {
                        enableVibration(true)
                    }
                )
            }
            val notif = NotificationCompat.Builder(this, channelId)
                .setContentTitle("GyerekZár figyelmeztetés")
                .setContentText(message)
                .setStyle(NotificationCompat.BigTextStyle().bigText(message))
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setColor(Color.parseColor("#DC2626"))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .build()
            nm.notify(3003, notif)
        }
    }

    private fun showTopWarningBanner(message: String) {
        if (!Settings.canDrawOverlays(this)) return
        mainHandler.post {
            runCatching {
                val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
                activeWarningView?.let { old ->
                    runCatching { wm.removeView(old) }
                    activeWarningView = null
                }

                val density = resources.displayMetrics.density
                val container = FrameLayout(this).apply {
                    setPadding(
                        (16 * density).toInt(),
                        (12 * density).toInt(),
                        (16 * density).toInt(),
                        (4 * density).toInt()
                    )
                }
                val tv = TextView(this).apply {
                    text = message
                    setTextColor(Color.WHITE)
                    textSize = 15f
                    typeface = Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    val hPad = (20 * density).toInt()
                    val vPad = (16 * density).toInt()
                    setPadding(hPad, vPad, hPad, vPad)
                    background = GradientDrawable().apply {
                        setColor(Color.parseColor("#DC2626"))
                        cornerRadius = 14 * density
                    }
                    elevation = 12 * density
                }
                container.addView(
                    tv,
                    FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.WRAP_CONTENT
                    )
                )

                val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                } else {
                    @Suppress("DEPRECATION")
                    WindowManager.LayoutParams.TYPE_PHONE
                }
                val params = WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.WRAP_CONTENT,
                    overlayType,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                    PixelFormat.TRANSLUCENT
                ).apply {
                    gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
                    y = 0
                }

                wm.addView(container, params)
                activeWarningView = container
                PolicyRepository.lastOverlayError = null

                mainHandler.postDelayed({
                    if (activeWarningView === container) {
                        runCatching { wm.removeView(container) }
                        activeWarningView = null
                    }
                }, 4_500L)
            }.onFailure { err ->
                PolicyRepository.lastOverlayError = err.localizedMessage ?: err.javaClass.simpleName
            }
        }
    }

    private fun showFullScreenBlockOverlay(reason: String, isDeviceLock: Boolean) {
        if (!Settings.canDrawOverlays(this) || PolicyRepository.mainActivityVisible) return
        if (PolicyRepository.isCallExempt(this)) return
        mainHandler.post {
            runCatching {
                val existing = activeBlockOverlay?.takeIf { it.isAttachedToWindow }
                if (existing != null && activeBlockIsDeviceLock == isDeviceLock) {
                    activeBlockReasonView?.text = reason
                } else {
                    removeBlockOverlayNow()

                    val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
                    val density = resources.displayMetrics.density
                    val root = LinearLayout(this).apply {
                        orientation = LinearLayout.VERTICAL
                        gravity = Gravity.CENTER
                        setBackgroundColor(Color.parseColor("#0F172A"))
                        val pad = (28 * density).toInt()
                        setPadding(pad, pad, pad, pad)
                    }

                    val badge = TextView(this).apply {
                        text = "GYEREKZÁR"
                        setTextColor(Color.WHITE)
                        textSize = 12f
                        typeface = Typeface.DEFAULT_BOLD
                        gravity = Gravity.CENTER
                        setPadding((14 * density).toInt(), (6 * density).toInt(), (14 * density).toInt(), (6 * density).toInt())
                        background = GradientDrawable().apply {
                            setColor(Color.parseColor("#DC2626"))
                            cornerRadius = 999f
                        }
                    }
                    root.addView(badge, LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                    ).apply { bottomMargin = (18 * density).toInt() })

                    val title = TextView(this).apply {
                        text = if (isDeviceLock) "A telefon zárolva van" else "Alkalmazás zárolva"
                        setTextColor(Color.WHITE)
                        textSize = 24f
                        typeface = Typeface.DEFAULT_BOLD
                        gravity = Gravity.CENTER
                    }
                    root.addView(title, LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                    ).apply { bottomMargin = (14 * density).toInt() })

                    val msgView = TextView(this).apply {
                        text = reason
                        setTextColor(Color.parseColor("#E2E8F0"))
                        textSize = 18f
                        gravity = Gravity.CENTER
                    }
                    root.addView(msgView, LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                    ).apply { bottomMargin = (28 * density).toInt() })

                    // Vészhívó gombok: zárolás alatt is lehessen telefonálni.
                    val policyNow = PolicyRepository.currentPolicy
                    for (contact in policyNow.emergencyContacts) {
                        val callBtn = Button(this).apply {
                            text = "Hívás: \${contact.label}"
                            setTextColor(Color.WHITE)
                            background = GradientDrawable().apply {
                                setColor(Color.parseColor("#047857"))
                                cornerRadius = 12 * density
                            }
                            setOnClickListener { startEmergencyCall(contact.phone) }
                        }
                        root.addView(callBtn, LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT
                        ).apply { bottomMargin = (10 * density).toInt() })
                    }
                    if (policyNow.allowDialerWhenLocked) {
                        val dialBtn = Button(this).apply {
                            text = "Telefon megnyitása"
                            setTextColor(Color.WHITE)
                            background = GradientDrawable().apply {
                                setColor(Color.parseColor("#047857"))
                                cornerRadius = 12 * density
                            }
                            setOnClickListener { startEmergencyCall(null) }
                        }
                        root.addView(dialBtn, LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT
                        ).apply { bottomMargin = (10 * density).toInt() })
                    }

                    if (!isDeviceLock) {
                        val homeBtn = Button(this).apply {
                            text = "Vissza a kezdőképernyőre"
                            setTextColor(Color.WHITE)
                            background = GradientDrawable().apply {
                                setColor(Color.parseColor("#1D4ED8"))
                                cornerRadius = 12 * density
                            }
                            setOnClickListener {
                                removeBlockOverlayNow()
                                val home = Intent(Intent.ACTION_MAIN).apply {
                                    addCategory(Intent.CATEGORY_HOME)
                                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                                }
                                runCatching { startActivity(home) }
                            }
                        }
                        root.addView(homeBtn, LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT
                        ).apply { bottomMargin = (12 * density).toInt() })
                    }

                    // Szándékosan nincs "Szülői belépés (PIN)" gomb a zároló képernyőn:
                    // a gyerek ne is próbálkozhasson. A szülő a GyerekZár appból lép be.

                    val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    } else {
                        @Suppress("DEPRECATION")
                        WindowManager.LayoutParams.TYPE_PHONE
                    }
                    val params = WindowManager.LayoutParams(
                        WindowManager.LayoutParams.MATCH_PARENT,
                        WindowManager.LayoutParams.MATCH_PARENT,
                        overlayType,
                        // A zarolokepernyo a TELJES kijelzot fedje: az allapotsav es a
                        // navigacios sav teruletet is, kulonben alul/felul res marad
                        // (tableten ez latvanyos volt).
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
                            WindowManager.LayoutParams.FLAG_LAYOUT_INSET_DECOR or
                            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                        PixelFormat.OPAQUE
                    ).apply {
                        gravity = Gravity.TOP or Gravity.START
                        x = 0
                        y = 0
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                            layoutInDisplayCutoutMode =
                                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                        }
                    }
                    root.fitsSystemWindows = false
                    // Biztos, ami biztos: a valodi kijelzomeretet allitjuk be, mert nehany
                    // keszuleken (tablet) a MATCH_PARENT a navigacios sav felett megall,
                    // es alul egy csik latszik.
                    runCatching {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                            val bounds = wm.maximumWindowMetrics.bounds
                            params.width = bounds.width()
                            params.height = bounds.height()
                        } else {
                            val size = android.graphics.Point()
                            @Suppress("DEPRECATION")
                            wm.defaultDisplay.getRealSize(size)
                            params.width = size.x
                            params.height = size.y
                        }
                    }
                    wm.addView(root, params)
                    activeBlockOverlay = root
                    activeBlockReasonView = msgView
                    activeBlockIsDeviceLock = isDeviceLock
                    PolicyRepository.lastOverlayError = null
                }
            }.onFailure { err ->
                PolicyRepository.lastOverlayError = err.localizedMessage ?: err.javaClass.simpleName
            }
        }
    }

    /**
     * Hívás indítása a zárolóképernyőről. A tárcsázót nyitjuk meg a beírt számmal,
     * és rövid időre felfüggesztjük a zárolást, hogy a hívás létrejöhessen.
     */
    private fun startEmergencyCall(phone: String?) {
        PolicyRepository.startCallGrace(90)
        cancelPendingDeviceLock()
        removeBlockOverlayNow()
        val intent = if (phone.isNullOrBlank()) {
            Intent(Intent.ACTION_DIAL)
        } else {
            Intent(Intent.ACTION_DIAL, android.net.Uri.parse("tel:" + android.net.Uri.encode(phone)))
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { startActivity(intent) }
    }

    private fun removeBlockOverlay() {
        mainHandler.post { removeBlockOverlayNow() }
    }

    private fun removeBlockOverlayNow() {
        activeBlockOverlay?.let { v ->
            runCatching { (getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(v) }
        }
        activeBlockOverlay = null
        activeBlockReasonView = null
        activeBlockIsDeviceLock = false
    }

    private fun startUpdateCheckLoop() {
        scope.launch {
            while (isActive) {
                runCatching {
                    val baseUrl = PolicyRepository.getServerHttpUrl(this@RemoteSyncService)
                    val req = Request.Builder().url("\$baseUrl/api/android/version").get().build()
                    client.newCall(req).execute().use { resp ->
                        val raw = resp.body?.string().orEmpty()
                        if (resp.isSuccessful && raw.trimStart().startsWith("{")) {
                            val obj = JSONObject(raw)
                            val remoteCode = obj.optInt("versionCode", BuildConfig.VERSION_CODE)
                            val remoteName = obj.optString("versionName", BuildConfig.VERSION_NAME)
                            if (remoteCode > BuildConfig.VERSION_CODE && remoteCode != lastNotifiedVersionCode) {
                                lastNotifiedVersionCode = remoteCode
                                postUpdateNotification(remoteName)
                            }
                        }
                    }
                }
                delay(6 * 60 * 60 * 1000L)
            }
        }
    }

    private fun postUpdateNotification(remoteName: String) {
        val channelId = "gyerekzar_updates"
        val nm = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(
                NotificationChannel(channelId, "GyerekZár frissítések", NotificationManager.IMPORTANCE_DEFAULT)
            )
        }
        val openIntent = Intent(this, MainActivity::class.java)
        val piFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val pi = PendingIntent.getActivity(this, 2002, openIntent, piFlags)
        val notif = NotificationCompat.Builder(this, channelId)
            .setContentTitle("Új GyerekZár verzió: v\$remoteName")
            .setContentText("Nyisd meg a GyerekZár appot a frissítéshez.")
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentIntent(pi)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .build()
        nm.notify(2002, notif)
    }

    private fun checkForegroundBlockNow(policy: ParentalPolicy) {
        val fgPkg = detectForegroundPackage() ?: return
        PolicyRepository.lastForegroundPackage = fgPkg
        if (PolicyRepository.isCallExempt(this)) return
        val reason = policy.isPackageBlocked(fgPkg) ?: return
        val now = System.currentTimeMillis()
        if (now - lastWatchdogTriggerMs > 1_200L) {
            lastWatchdogTriggerMs = now
            triggerBlockEnforcement(reason, fgPkg)
        }
    }

    private fun triggerBlockEnforcement(reason: String, blockedPkg: String?) {
        if (PolicyRepository.isCallExempt(this)) return
        val isDeviceLock = PolicyRepository.currentPolicy.isDeviceBlockedNow() != null
        if (!PolicyRepository.mainActivityVisible) {
            showFullScreenBlockOverlay(reason, isDeviceLock = isDeviceLock)
        }
        // Ha a teljes képernyős zárolás már KINT VAN (tényleg a képernyőn), NE nyomkodjuk
        // újra a HOME gombot és ne indítsuk újra a zároló képernyőt - ettől villogott.
        if (activeBlockOverlay?.isAttachedToWindow == true) return
        val acc = AppBlockerAccessibilityService.instance
        if (acc != null) {
            acc.kickToHomeAndLock(reason, blockedPkg)
            return
        }
        launchLockOverlay(reason, blockedPkg)
    }

    private fun launchLockOverlay(reason: String, blockedPkg: String?) {
        val intent = Intent(this, LockOverlayActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
            putExtra("BLOCK_REASON", reason)
            if (blockedPkg != null) putExtra("BLOCKED_PACKAGE", blockedPkg)
        }
        runCatching { startActivity(intent) }
    }

    private fun startPolicyPollLoop() {
        scope.launch {
            while (isActive) {
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                if (pm.isInteractive) {
                    // Bekapcsolt képernyőnél sűrűn kérdezünk, hogy a szülői
                    // parancs (zárolás/feloldás) pár másodpercen belül megérkezzen.
                    fetchPolicyOnce()
                    delay(5_000)
                } else {
                    // Kikapcsolt képernyőnél nincs mit tiltani, ezért ritkábban
                    // kérdezünk, de 5 másodpercenként figyeljük a felébredést.
                    var waitedMs = 0L
                    while (isActive && waitedMs < 60_000L) {
                        delay(5_000)
                        waitedMs += 5_000L
                        val pmNow = getSystemService(Context.POWER_SERVICE) as PowerManager
                        if (pmNow.isInteractive) break
                    }
                    fetchPolicyOnce()
                }
            }
        }
    }

    private fun fetchPolicyOnce() {
        val code = PolicyRepository.getPairingCode(this) ?: return
        if (code.isBlank()) return
        val baseUrl = PolicyRepository.getServerHttpUrl(this)
        runCatching {
            val req = Request.Builder()
                .url("\$baseUrl/api/device/single?pairingCode=\$code")
                .get()
                .build()
            client.newCall(req).execute().use { resp ->
                val body = resp.body?.string()
                if (resp.isSuccessful && body != null && body.trimStart().startsWith("{")) {
                    val updated = PolicyRepository.updateFromDeviceJson(this@RemoteSyncService, body)
                    enforceLockIfNeeded(updated)
                } else {
                    PolicyRepository.lastSyncError = "Szerver válasz: HTTP \${resp.code}"
                }
            }
        }.onFailure { err ->
            PolicyRepository.lastSyncError = err.localizedMessage ?: "Hálózati hiba"
        }
    }

    private fun startForegroundWatchdogLoop() {
        scope.launch {
            while (isActive) {
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                if (pm.isInteractive) {
                    val policy = PolicyRepository.currentPolicy
                    checkRemainingTimeWarnings(policy)
                    checkForegroundBlockNow(policy)
                }
                delay(1_200)
            }
        }
    }

    private fun sendHeartbeatNow(minutes: Int, fgPkg: String?): Boolean {
        val code = PolicyRepository.getPairingCode(this@RemoteSyncService)?.trim().orEmpty()
        if (code.isBlank()) return false
        val baseUrl = PolicyRepository.getServerHttpUrl(this@RemoteSyncService)
        val json = JSONObject().apply {
            put("pairingCode", code)
            put("minutes", minutes)
            put("appVersionCode", BuildConfig.VERSION_CODE)
            put("appVersionName", BuildConfig.VERSION_NAME)
            if (!fgPkg.isNullOrBlank()) put("packageName", fgPkg)
        }
        return runCatching {
            val req = Request.Builder()
                .url("\$baseUrl/api/device/tick")
                .post(json.toString().toRequestBody("application/json".toMediaType()))
                .build()
            client.newCall(req).execute().use { resp ->
                val body = resp.body?.string()
                if (resp.isSuccessful && body != null && body.trimStart().startsWith("{")) {
                    val root = JSONObject(body)
                    val dev = root.optJSONObject("device")
                    if (dev != null) {
                        val updated = PolicyRepository.updateFromDeviceJson(
                            this@RemoteSyncService,
                            dev.toString()
                        )
                        enforceLockIfNeeded(updated)
                        val allowed = root.optBoolean("allowed", true)
                        val blockReason = root.optString("blockReason", "").trim()
                        if (!allowed && blockReason.isNotEmpty() && !fgPkg.isNullOrBlank()) {
                            if (updated.isPackageBlocked(fgPkg) != null || updated.isDeviceBlockedNow() != null) {
                                triggerBlockEnforcement(blockReason, fgPkg)
                            }
                        }
                        true
                    } else {
                        false
                    }
                } else {
                    false
                }
            }
        }.getOrDefault(false)
    }

    private fun startUsageTickLoop() {
        scope.launch {
            var lastElapsedMs = SystemClock.elapsedRealtime()
            var accumulatedMs = 0L
            // Send an initial 0-minute heartbeat so parent immediately sees the APK version
            sendHeartbeatNow(0, detectForegroundPackage())
            while (isActive) {
                delay(15_000)
                val nowElapsed = SystemClock.elapsedRealtime()
                val delta = (nowElapsed - lastElapsedMs).coerceIn(0L, 120_000L)
                lastElapsedMs = nowElapsed

                val code = PolicyRepository.getPairingCode(this@RemoteSyncService)
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                if (code.isNullOrBlank() || !pm.isInteractive) {
                    continue
                }

                accumulatedMs += delta
                if (accumulatedMs < 60_000L) {
                    continue
                }
                val wholeMinutes = (accumulatedMs / 60_000L).toInt().coerceIn(1, 5)
                accumulatedMs %= 60_000L

                val fgPkg = detectForegroundPackage()
                val syncOk = sendHeartbeatNow(wholeMinutes, fgPkg)
                if (!syncOk) {
                    var offlineUpdated = PolicyRepository.currentPolicy
                    repeat(wholeMinutes) {
                        offlineUpdated = PolicyRepository.incrementLocalUsageOffline(
                            this@RemoteSyncService,
                            fgPkg
                        )
                    }
                    enforceLockIfNeeded(offlineUpdated)
                }
            }
        }
    }

    private fun hasUsageStatsPermission(): Boolean {
        val appOps = getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), packageName)
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), packageName)
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    private fun detectForegroundPackage(): String? {
        val accPkg = PolicyRepository.activeForegroundPackage
        if (!accPkg.isNullOrBlank() && !PolicyRepository.isIgnoredForegroundPackage(accPkg)) {
            lastKnownForegroundPkg = accPkg
            PolicyRepository.lastForegroundPackage = accPkg
            return accPkg
        }
        if (!hasUsageStatsPermission()) {
            return lastKnownForegroundPkg
        }
        val usm = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val end = System.currentTimeMillis()
        val begin = end - 15 * 60_000L
        val events = usm.queryEvents(begin, end) ?: return lastKnownForegroundPkg
        val event = UsageEvents.Event()
        var lastPkg: String? = null
        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            val isResumed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                event.eventType == UsageEvents.Event.ACTIVITY_RESUMED ||
                    @Suppress("DEPRECATION")
                    event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
            } else {
                @Suppress("DEPRECATION")
                event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
            }
            val pkg = event.packageName
            if (isResumed && !pkg.isNullOrBlank() && !PolicyRepository.isIgnoredForegroundPackage(pkg)) {
                lastPkg = pkg
            }
        }
        if (lastPkg != null) {
            lastKnownForegroundPkg = lastPkg
            return lastPkg
        }
        // Fallback for long single-app sessions after service restart
        val stats = runCatching {
            usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, end - 24 * 60 * 60_000L, end)
        }.getOrNull().orEmpty()
        val recentPkg = stats
            .filter { !it.packageName.isNullOrBlank() && !PolicyRepository.isIgnoredForegroundPackage(it.packageName) }
            .maxByOrNull { it.lastTimeUsed }
            ?.packageName
        if (!recentPkg.isNullOrBlank()) {
            lastKnownForegroundPkg = recentPkg
        }
        return lastKnownForegroundPkg
    }

    override fun onDestroy() {
        cancelPendingDeviceLock()
        mainHandler.removeCallbacksAndMessages(null)
        activeWarningView?.let { v ->
            runCatching { (getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(v) }
            activeWarningView = null
        }
        removeBlockOverlayNow()
        webSocket?.close(1000, "Service stopped")
        scope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}

class BootReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_KEEPALIVE = "hu.gyerekzar.parental.KEEPALIVE"

        /**
         * Orszem: ha a rendszer barmiert leallitja a hatterszolgaltatast
         * (akkumulator-kimeles, app bezarasa, frissites), ez ujra elinditja.
         */
        fun scheduleKeepAlive(context: Context, delayMs: Long) {
            runCatching {
                val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
                val intent = Intent(context, BootReceiver::class.java).setAction(ACTION_KEEPALIVE)
                val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                } else {
                    PendingIntent.FLAG_UPDATE_CURRENT
                }
                val pi = PendingIntent.getBroadcast(context, 4711, intent, flags)
                val triggerAt = System.currentTimeMillis() + delayMs
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi)
                }
            }
        }

        fun startSyncService(context: Context) {
            val svc = Intent(context, RemoteSyncService::class.java)
            runCatching {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(svc)
                } else {
                    context.startService(svc)
                }
            }
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        // Ujraindulas UTAN es frissites UTAN is azonnal elinditjuk a szolgaltatast,
        // kulonben a frissitest koveto leallas utan semmi nem merne az idot es nem zarolna.
        val action = intent.action
        val shouldStart = action == Intent.ACTION_BOOT_COMPLETED ||
            action == Intent.ACTION_LOCKED_BOOT_COMPLETED ||
            action == "android.intent.action.QUICKBOOT_POWERON" ||
            action == Intent.ACTION_MY_PACKAGE_REPLACED ||
            action == ACTION_KEEPALIVE
        if (shouldStart) {
            startSyncService(context)
            // A kovetkezo ellenorzes mindig be van idozitve.
            scheduleKeepAlive(context, 15 * 60 * 1000L)
        }
    }
}
`,
    },
    {
      path: 'app/src/main/java/hu/gyerekzar/parental/PinSecurityManager.kt',
      language: 'kotlin',
      description: 'PBKDF2WithHmacSHA256 sózott szülői PIN-kód védelem a készüléken',
      content: `package hu.gyerekzar.parental

import android.content.Context
import android.util.Base64
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

object PinSecurityManager {
    private const val PREFS = "gyerekzar_pin_prefs"
    private const val KEY_SALT = "pin_salt"
    private const val KEY_HASH = "pin_hash"

    fun isPinConfigured(context: Context): Boolean {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        return prefs.contains(KEY_HASH) && prefs.contains(KEY_SALT)
    }

    fun setPin(context: Context, pin: String): Boolean {
        if (!pin.matches(Regex("^\\\\d{4,8}$"))) return false
        val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
        val hash = pbkdf2(pin, salt)
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SALT, Base64.encodeToString(salt, Base64.NO_WRAP))
            .putString(KEY_HASH, Base64.encodeToString(hash, Base64.NO_WRAP))
            .apply()
        return true
    }

    fun verifyPin(context: Context, pin: String): Boolean {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val saltB64 = prefs.getString(KEY_SALT, null) ?: return false
        val hashB64 = prefs.getString(KEY_HASH, null) ?: return false
        val salt = Base64.decode(saltB64, Base64.NO_WRAP)
        val expected = Base64.decode(hashB64, Base64.NO_WRAP)
        val actual = pbkdf2(pin, salt)
        return MessageDigest.isEqual(expected, actual)
    }

    private fun pbkdf2(pin: String, salt: ByteArray): ByteArray {
        val spec = PBEKeySpec(pin.toCharArray(), salt, 65536, 256)
        return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
            .generateSecret(spec)
            .encoded
    }
}
`,
    },
    {
      path: 'app/src/main/java/hu/gyerekzar/parental/MainActivity.kt',
      language: 'kotlin',
      description: 'Jetpack Compose Párosító kód megadás, Szülői PIN felület és engedély-beállító',
      content: `package hu.gyerekzar.parental

import android.app.AppOpsManager
import android.app.admin.DevicePolicyManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.LifecycleOwner
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit

data class PermissionSnapshot(
    val overlayOk: Boolean = false,
    val accessibilityOk: Boolean = false,
    val adminOk: Boolean = false,
    val usageOk: Boolean = false,
    val batteryOk: Boolean = false,
    val notificationOk: Boolean = true
)

fun checkPermissions(context: Context): PermissionSnapshot {
    val overlayOk = Settings.canDrawOverlays(context)
    val adminOk = DeviceAdminReceiver.isActive(context)

    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val usageMode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        appOps.unsafeCheckOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            context.packageName
        )
    } else {
        @Suppress("DEPRECATION")
        appOps.checkOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            context.packageName
        )
    }
    val usageOk = usageMode == AppOpsManager.MODE_ALLOWED

    val enabledServices = Settings.Secure.getString(
        context.contentResolver,
        Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
    ) ?: ""
    val accessibilityOk = enabledServices.contains(context.packageName)

    val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
    val batteryOk = pm.isIgnoringBatteryOptimizations(context.packageName)

    val notificationOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    } else {
        true
    }

    return PermissionSnapshot(
        overlayOk = overlayOk,
        accessibilityOk = accessibilityOk,
        adminOk = adminOk,
        usageOk = usageOk,
        batteryOk = batteryOk,
        notificationOk = notificationOk
    )
}

class MainActivity : ComponentActivity() {
    override fun onResume() {
        super.onResume()
        PolicyRepository.mainActivityVisible = true
        val hideSvc = Intent(this, RemoteSyncService::class.java).apply {
            action = RemoteSyncService.ACTION_HIDE_BLOCK_OVERLAY
        }
        runCatching { startService(hideSvc) }
    }

    override fun onPause() {
        PolicyRepository.mainActivityVisible = false
        super.onPause()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        PolicyRepository.load(this)
        val svc = Intent(this, RemoteSyncService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(svc)
        } else {
            startService(svc)
        }

        setContent {
            MaterialTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    GyerekZarHomeScreen(
                        onRequestOverlay = {
                            val intent = Intent(
                                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                Uri.parse("package:\$packageName")
                            )
                            startActivity(intent)
                        },
                        onRequestDeviceAdmin = {
                            val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                                putExtra(
                                    DevicePolicyManager.EXTRA_DEVICE_ADMIN,
                                    DeviceAdminReceiver.componentName(this@MainActivity)
                                )
                                putExtra(
                                    DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                                    "Távoli képernyőzároláshoz szükséges."
                                )
                            }
                            startActivity(intent)
                        },
                        onOpenAccessibility = {
                            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                        },
                        onOpenAppDetails = {
                            val intent = Intent(
                                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.fromParts("package", packageName, null)
                            )
                            startActivity(intent)
                        },
                        onOpenUsageAccess = {
                            val specific = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
                                data = Uri.parse("package:\$packageName")
                            }
                            runCatching { startActivity(specific) }.onFailure {
                                startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                            }
                        },
                        onRequestBatteryUnrestricted = {
                            val intent = Intent(
                                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                                Uri.parse("package:\$packageName")
                            )
                            runCatching { startActivity(intent) }.onFailure {
                                startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                            }
                        }
                    )
                }
            }
        }
    }
}

@Composable
fun GyerekZarHomeScreen(
    onRequestOverlay: () -> Unit,
    onRequestDeviceAdmin: () -> Unit,
    onOpenAccessibility: () -> Unit,
    onOpenAppDetails: () -> Unit,
    onOpenUsageAccess: () -> Unit,
    onRequestBatteryUnrestricted: () -> Unit
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val scope = rememberCoroutineScope()
    val httpClient = remember {
        OkHttpClient.Builder()
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(12, TimeUnit.SECONDS)
            .build()
    }

    var isPinConfigured by remember { mutableStateOf(PinSecurityManager.isPinConfigured(context)) }
    var isUnlocked by remember { mutableStateOf(false) }
    var pairingCode by remember { mutableStateOf(PolicyRepository.getPairingCode(context) ?: "") }
    var serverUrl by remember { mutableStateOf(PolicyRepository.getServerHttpUrl(context)) }
    var showServerEdit by remember {
        mutableStateOf(
            serverUrl.contains("ais-dev-") || serverUrl.contains("onrender.com") || serverUrl.contains("example")
        )
    }
    var pinInput by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var statusMsg by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var policyState by remember { mutableStateOf(PolicyRepository.currentPolicy) }
    var lastSyncMs by remember { mutableStateOf(PolicyRepository.lastSyncTimestampMs) }
    var perms by remember { mutableStateOf(checkPermissions(context)) }
    var diagText by remember { mutableStateOf("") }

    LaunchedEffect(Unit) {
        while (true) {
            diagText = "hangmód: " + PolicyRepository.audioModeName(context) +
                " · hívásnak látszik: " + (if (PolicyRepository.isCallActive(context)) "IGEN" else "nem") +
                " · zárolás most: " + (PolicyRepository.currentPolicy.isDeviceBlockedNow() ?: "nincs") +
                " · előtér: " + (PolicyRepository.lastForegroundPackage ?: "-") +
                " · szolgáltatás: " + (
                    if (PolicyRepository.lastSyncTimestampMs > 0L)
                        "\${(System.currentTimeMillis() - PolicyRepository.lastSyncTimestampMs) / 1000} mp-e jelzett"
                    else "MÉG NEM JELZETT"
                )
            kotlinx.coroutines.delay(2000)
        }
    }

    var checkingUpdate by remember { mutableStateOf(false) }
    var remoteVersionCode by remember { mutableStateOf<Int?>(null) }
    var remoteVersionName by remember { mutableStateOf<String?>(null) }
    var remoteApkUrl by remember { mutableStateOf<String?>(null) }
    var updateNotes by remember { mutableStateOf<String?>(null) }
    var updateStatusMsg by remember { mutableStateOf<String?>(null) }
    var downloadingUpdate by remember { mutableStateOf(false) }

    /** Vésztartalék: ha a beépített telepítés nem megy, böngészőben nyitjuk meg. */
    fun openApkInBrowser(apkUrl: String) {
        val cleanApkUrl = apkUrl.trim()
        if (!cleanApkUrl.startsWith("http://") && !cleanApkUrl.startsWith("https://")) {
            updateStatusMsg = "Nincs érvényes APK letöltési link beállítva a szerveren."
            return
        }
        runCatching {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(cleanApkUrl)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            updateStatusMsg = "Megnyitva a böngészőben! Letöltés után koppints a gyerekzar.apk fájlra a telepítéshez."
        }.onFailure { err ->
            updateStatusMsg = "Nem sikerült megnyitni a böngészőt: \${err.message ?: "Ismeretlen hiba"}"
        }
    }

    /**
     * Az app maga tölti le az új verziót és indítja a rendszer telepítőjét.
     * Így a böngésző és a Letöltések mappa kimarad, és nem a Chrome-nak,
     * hanem egyszer a GyerekZárnak kell engedélyt adni a telepítésre.
     */
    suspend fun downloadAndInstallUpdate(apkUrl: String) {
        val cleanApkUrl = apkUrl.trim()
        if (!cleanApkUrl.startsWith("http://") && !cleanApkUrl.startsWith("https://")) {
            updateStatusMsg = "Nincs érvényes APK letöltési link beállítva a szerveren."
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !context.packageManager.canRequestPackageInstalls()
        ) {
            updateStatusMsg =
                "Engedélyezd a GyerekZárnak az alkalmazások telepítését (most megnyitom a beállítást), utána nyomd meg újra a gombot."
            runCatching {
                context.startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + context.packageName)
                    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
            }
            return
        }

        downloadingUpdate = true
        updateStatusMsg = "Frissítés letöltése..."
        val fileResult = withContext(Dispatchers.IO) {
            runCatching {
                // Nagyobb fajl: hosszabb turelmi ido, mint a sima lekerdezeseknel.
                val downloadClient = httpClient.newBuilder()
                    .readTimeout(120, TimeUnit.SECONDS)
                    .callTimeout(10, TimeUnit.MINUTES)
                    .build()
                val req = Request.Builder().url(cleanApkUrl).get().build()
                downloadClient.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) {
                        throw IllegalStateException("Letöltés sikertelen (HTTP \${resp.code}).")
                    }
                    val body = resp.body ?: throw IllegalStateException("Üres válasz érkezett.")
                    val dir = java.io.File(context.cacheDir, "updates").apply { mkdirs() }
                    val outFile = java.io.File(dir, "gyerekzar-update.apk")
                    if (outFile.exists()) outFile.delete()
                    body.byteStream().use { input ->
                        java.io.FileOutputStream(outFile).use { output -> input.copyTo(output) }
                    }
                    if (outFile.length() < 200_000L) {
                        throw IllegalStateException("A letöltött fájl hibásnak tűnik.")
                    }
                    outFile
                }
            }
        }
        downloadingUpdate = false

        fileResult.onSuccess { file ->
            runCatching {
                val uri = androidx.core.content.FileProvider.getUriForFile(
                    context,
                    context.packageName + ".updates",
                    file
                )
                val install = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(uri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(install)
                updateStatusMsg = "A telepítő elindult — koppints a Telepítés gombra. A beállítások megmaradnak."
            }.onFailure { err ->
                updateStatusMsg =
                    "A telepítő nem indult el (\${err.message ?: "ismeretlen hiba"}). Próbáld a böngészős letöltést."
            }
        }.onFailure { err ->
            updateStatusMsg = "Letöltés sikertelen: \${err.message ?: "hálózati hiba"}"
        }
    }

    suspend fun checkForAppUpdate(silent: Boolean = false) {
        val cleanUrl = serverUrl.trim().trimEnd('/')
        if (!cleanUrl.startsWith("http://") && !cleanUrl.startsWith("https://")) return
        checkingUpdate = true
        if (!silent) updateStatusMsg = "Frissítések ellenőrzése..."
        val checkResult = withContext(Dispatchers.IO) {
            runCatching {
                val req = Request.Builder().url("\$cleanUrl/api/android/version").get().build()
                httpClient.newCall(req).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful || !raw.trimStart().startsWith("{")) {
                        throw IllegalStateException("Nem érhető el a verzióinformáció (HTTP \${resp.code}).")
                    }
                    val obj = JSONObject(raw)
                    val code = obj.optInt("versionCode", BuildConfig.VERSION_CODE)
                    val name = obj.optString("versionName", BuildConfig.VERSION_NAME)
                    val url = obj.optString("apkDownloadUrl", "").trim().ifBlank { null }
                    val notes = obj.optString("notes", "").trim().ifBlank { null }
                    listOf(code, name, url, notes)
                }
            }
        }
        checkingUpdate = false
        checkResult.onSuccess { info ->
            val code = info[0] as Int
            val name = info[1] as String
            val url = info[2] as String?
            val notes = info[3] as String?
            remoteVersionCode = code
            remoteVersionName = name
            remoteApkUrl = url
            updateNotes = notes
            if (code > BuildConfig.VERSION_CODE) {
                updateStatusMsg = "Új verzió érhető el: v\$name!"
            } else if (!silent) {
                updateStatusMsg = "Naprakész: a legújabb verzió (v\${BuildConfig.VERSION_NAME}) fut."
            }
        }.onFailure { err ->
            if (!silent) {
                updateStatusMsg = "Ellenőrzés sikertelen: \${err.message ?: "Hálózati hiba"}"
            }
        }
    }

    LaunchedEffect(isUnlocked) {
        if (isUnlocked) {
            checkForAppUpdate(silent = true)
        }
    }

    DisposableEffect(context) {
        val owner = context as? LifecycleOwner
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                perms = checkPermissions(context)
                policyState = PolicyRepository.load(context)
                lastSyncMs = PolicyRepository.lastSyncTimestampMs
            }
        }
        owner?.lifecycle?.addObserver(observer)
        onDispose {
            owner?.lifecycle?.removeObserver(observer)
        }
    }

    suspend fun performPairAndSync(code: String, url: String) {
        val cleanCode = code.filter { it.isDigit() }
        val normalizedOrigin = PolicyRepository.normalizeServerOrigin(url)
        if (cleanCode.length != 6) {
            errorMsg = "A párosító kódnak pontosan 6 számjegyből kell állnia."
            return
        }
        if (normalizedOrigin == null) {
            showServerEdit = true
            errorMsg = "Érvénytelen szervercím. Másold be a szülői oldal teljes publikus https:// címét!"
            return
        }
        if (normalizedOrigin.contains("ais-dev-")) {
            showServerEdit = true
            errorMsg = "Ez a privát előnézeti cím (ais-dev-...), erről a telefon nem tud kapcsolódni. Előbb tedd közzé (Publish) a szülői oldalt, és annak a publikus címét írd be!"
            return
        }

        busy = true
        errorMsg = null
        statusMsg = "Kapcsolódás a szülői szerverhez..."

        val result = withContext(Dispatchers.IO) {
            runCatching {
                val bodyJson = JSONObject().apply {
                    put("pairingCode", cleanCode)
                    put("deviceModel", Build.MODEL ?: "Android telefon")
                    put("appVersionCode", BuildConfig.VERSION_CODE)
                    put("appVersionName", BuildConfig.VERSION_NAME)
                }
                val req = Request.Builder()
                    .url("\$normalizedOrigin/api/device/pair")
                    .post(bodyJson.toString().toRequestBody("application/json".toMediaType()))
                    .build()
                httpClient.newCall(req).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    val finalUrl = resp.request.url.toString()
                    if (
                        finalUrl.contains("accounts.google.com") ||
                        finalUrl.contains("__cookie_check") ||
                        finalUrl.contains("ais-dev-") ||
                        raw.trimStart().startsWith("<!", ignoreCase = true) ||
                        raw.trimStart().startsWith("<html", ignoreCase = true)
                    ) {
                        throw IllegalStateException(
                            "A megadott szervercím nem nyilvános (bejelentkezést kér). Tedd közzé (Publish) a szülői oldalt, és másold be a publikus linkjét!"
                        )
                    }
                    if (resp.code == 404 && !raw.trimStart().startsWith("{")) {
                        throw IllegalStateException(
                            "A szerver nem található ezen a címen (HTTP 404). Ellenőrizd a szervercímet, és hogy közzé van-e téve (Publish) a szülői oldal!"
                        )
                    }
                    if (!resp.isSuccessful) {
                        val errText = runCatching { JSONObject(raw).optString("error") }.getOrNull()
                        throw IllegalStateException(
                            if (!errText.isNullOrBlank()) errText else "Nem sikerült a kapcsolódás (HTTP \${resp.code}). Ellenőrizd a szervercímet és a 6 jegyű kódot!"
                        )
                    }
                    if (!raw.trimStart().startsWith("{")) {
                        throw IllegalStateException(
                            "A szerver váratlan választ adott — ellenőrizd a megadott szervercímet."
                        )
                    }
                    val devObj = JSONObject(raw).optJSONObject("device")
                        ?: throw IllegalStateException("Hiányzó készülékadat a szerver válaszából.")
                    PolicyRepository.setServerHttpUrl(context, normalizedOrigin)
                    PolicyRepository.setPairingCode(context, cleanCode)
                    PolicyRepository.updateFromDeviceJson(context, devObj.toString())
                }
            }
        }

        busy = false
        result.onSuccess { synced ->
            serverUrl = normalizedOrigin
            policyState = synced
            lastSyncMs = PolicyRepository.lastSyncTimestampMs
            val blockedCount = synced.apps.count { it.status == "blocked" }
            statusMsg = "Sikeresen összekapcsolva: \${synced.deviceName} (\$blockedCount tiltott app szinkronizálva)"
            val svc = Intent(context, RemoteSyncService::class.java).apply {
                action = RemoteSyncService.ACTION_SYNC_NOW
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(svc)
            } else {
                context.startService(svc)
            }
        }.onFailure { err ->
            statusMsg = null
            showServerEdit = true
            errorMsg = when (err) {
                is java.net.UnknownHostException -> "Nincs internetkapcsolat vagy hibás a szervercím."
                is java.net.SocketTimeoutException -> "A szerver nem válaszolt időben. Próbáld újra néhány másodperc múlva!"
                is javax.net.ssl.SSLException -> "Biztonságos (HTTPS) kapcsolat hiba — ellenőrizd a szervercímet."
                else -> err.message ?: "Nem sikerült kapcsolódni a szerverhez."
            }
        }
    }

    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scrollState)
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("GyerekZár (v\${BuildConfig.VERSION_NAME}) — Gyerek telefon", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)

        val topHasNewer = remoteVersionCode != null && remoteVersionCode!! > BuildConfig.VERSION_CODE
        if (isUnlocked && topHasNewer && remoteApkUrl != null) {
            Card(
                colors = CardDefaults.cardColors(
                    containerColor = MaterialTheme.colorScheme.errorContainer,
                    contentColor = MaterialTheme.colorScheme.onErrorContainer
                ),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "↑ Új verzió érhető el: v\$remoteVersionName",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        "Egy koppintás: az app letölti és elindítja a telepítést. A PIN, a párosítás és az engedélyek megmaradnak.",
                        style = MaterialTheme.typography.bodySmall
                    )
                    Button(
                        onClick = { scope.launch { downloadAndInstallUpdate(remoteApkUrl!!) } },
                        enabled = !checkingUpdate && !downloadingUpdate,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(if (downloadingUpdate) "Letöltés..." else "Frissítés letöltése és telepítése")
                    }
                    TextButton(
                        onClick = { openApkInBrowser(remoteApkUrl!!) },
                        enabled = !downloadingUpdate,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Ha nem megy: letöltés böngészőben")
                    }
                }
            }
        }

        if (!isPinConfigured) {
            Text("1. lépés: Állíts be egy 4–8 számjegyű helyi PIN-kódot (ez védi a GyerekZár beállításait ezen a telefonon).")
            OutlinedTextField(
                value = pinInput,
                onValueChange = { pinInput = it.filter { ch -> ch.isDigit() }.take(8) },
                label = { Text("Új PIN-kód (4–8 szám)") },
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth()
            )
            Button(
                onClick = {
                    if (PinSecurityManager.setPin(context, pinInput)) {
                        isPinConfigured = true
                        isUnlocked = true
                        pinInput = ""
                        errorMsg = null
                    } else {
                        errorMsg = "A PIN-kódnak 4–8 számjegyből kell állnia."
                    }
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("PIN mentése és tovább")
            }
        } else if (!isUnlocked) {
            Text("Add meg a helyi szülői PIN-kódot a beállításokhoz.")
            OutlinedTextField(
                value = pinInput,
                onValueChange = { pinInput = it.filter { ch -> ch.isDigit() }.take(8) },
                label = { Text("Szülői PIN") },
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth()
            )
            Button(
                onClick = {
                    if (PinSecurityManager.verifyPin(context, pinInput)) {
                        isUnlocked = true
                        pinInput = ""
                        errorMsg = null
                        perms = checkPermissions(context)
                    } else {
                        errorMsg = "Hibás PIN-kód."
                    }
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Belépés")
            }
        } else {
            // STEP 1: PAIRING & SYNC STATUS
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("1. Összekapcsolás a szülői fiókkal", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)

                    OutlinedTextField(
                        value = pairingCode,
                        onValueChange = { pairingCode = it.filter { ch -> ch.isDigit() }.take(6) },
                        label = { Text("6 jegyű párosító kód (a szülői oldalról)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = { scope.launch { performPairAndSync(pairingCode, serverUrl) } },
                            enabled = !busy,
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(if (busy) "Kapcsolódás..." else "Összekapcsolás")
                        }
                        if (policyState.deviceId.isNotBlank()) {
                            OutlinedButton(
                                onClick = { scope.launch { performPairAndSync(pairingCode, serverUrl) } },
                                enabled = !busy
                            ) {
                                Text("Frissítés")
                            }
                        }
                    }

                    Text(
                        "Aktív szerver: \$serverUrl",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )

                    Text(
                        "Diagnosztika - \$diagText",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )

                    if (statusMsg != null) {
                        Text(statusMsg!!, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodySmall)
                    }
                    if (errorMsg != null) {
                        Text(errorMsg!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium)
                    }

                    val blockedApps = policyState.apps.filter { it.status == "blocked" }.map { it.appName }
                    val timeFmt = remember { SimpleDateFormat("HH:mm:ss", Locale.getDefault()) }
                    val syncTimeStr = if (lastSyncMs > 0L) timeFmt.format(Date(lastSyncMs)) else "még nem volt"
                    if (policyState.deviceId.isNotBlank()) {
                        Text(
                            "✓ Kapcsolódva: \${policyState.deviceName} · Limit: \${policyState.effectiveDailyLimitMinutes()}p · Utolsó szinkron: \$syncTimeStr",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Medium
                        )
                        Text(
                            if (blockedApps.isEmpty()) "Tiltott appok: nincs" else "Tiltott appok (\${blockedApps.size}): \${blockedApps.joinToString(", ")}",
                            style = MaterialTheme.typography.bodySmall
                        )
                    } else {
                        Text(
                            "✗ Még nincs élő kapcsolat a szerverrel.",
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                }
            }

            // STEP 2: PERMISSIONS WITH LIVE CHECKS
            val readyCount = listOf(perms.accessibilityOk, perms.overlayOk, perms.adminOk, perms.usageOk).count { it }
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "2. Szükséges engedélyek (\$readyCount / 4 kész)",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        "Az appok (pl. Facebook, Instagram) blokkolásához a piros X-szel jelölt sorokra koppintva kapcsold be őket:",
                        style = MaterialTheme.typography.bodySmall
                    )

                    PermissionRowButton(
                        title = "1. Megjelenítés más appok felett",
                        ok = perms.overlayOk,
                        subtitle = "Ettől ugrik fel a tiltó képernyő a Facebook/Instagram elé.",
                        onClick = onRequestOverlay
                    )

                    PermissionRowButton(
                        title = "2. Alkalmazásfigyelő (Kisegítő lehetőségek)",
                        ok = perms.accessibilityOk,
                        subtitle = "Kisegítő lehetőségek -> Telepített appok -> GyerekZár -> BE.",
                        onClick = onOpenAccessibility
                    )

                    if (!perms.accessibilityOk) {
                        OutlinedButton(
                            onClick = onOpenAppDetails,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Ha szürke a kapcsoló: App infó (⋮ -> Korlátozott beállítás eng.)")
                        }
                    }

                    PermissionRowButton(
                        title = "3. Eszközadminisztrátor",
                        ok = perms.adminOk,
                        subtitle = "Távoli lezáráshoz és törlésvédelemhez.",
                        onClick = onRequestDeviceAdmin
                    )

                    PermissionRowButton(
                        title = "4. Használati adatok hozzáférés",
                        ok = perms.usageOk,
                        subtitle = "Napi percek számolásához és háttérfigyeléshez.",
                        onClick = onOpenUsageAccess
                    )

                    PermissionRowButton(
                        title = "5. Akkumulátor: Korlátlan (ajánlott)",
                        ok = perms.batteryOk,
                        subtitle = "Hogy a telefon ne állítsa le a háttérben.",
                        onClick = onRequestBatteryUnrestricted
                    )

                    val notifLauncher = rememberLauncherForActivityResult(
                        contract = ActivityResultContracts.RequestPermission()
                    ) {
                        perms = checkPermissions(context)
                    }
                    PermissionRowButton(
                        title = "6. Értesítések (figyelmeztetésekhez)",
                        ok = perms.notificationOk,
                        subtitle = "Android 13+ készüléken az 5/1 perces figyelmeztetéshez és frissítésjelzéshez.",
                        onClick = {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                notifLauncher.launch(android.Manifest.permission.POST_NOTIFICATIONS)
                            }
                        }
                    )

                    OutlinedButton(
                        onClick = {
                            val svc = Intent(context, RemoteSyncService::class.java).apply {
                                action = RemoteSyncService.ACTION_TEST_WARNING
                            }
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                context.startForegroundService(svc)
                            } else {
                                context.startService(svc)
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Teszt piros figyelmeztetés megjelenítése (4,5 mp)")
                    }

                    val accRunning = AppBlockerAccessibilityService.instance != null
                    val fgNow = PolicyRepository.activeForegroundPackage ?: "még nincs észlelve"
                    Text(
                        if (accRunning) {
                            "Alkalmazásfigyelő motor: Aktív · Előtér app: \$fgNow"
                        } else {
                            "Alkalmazásfigyelő motor: NEM fut — kapcsold ki majd újra be a Kisegítő lehetőségekben!"
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = if (accRunning) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.error
                    )
                    val overlayErr = PolicyRepository.lastOverlayError
                    if (!overlayErr.isNullOrBlank()) {
                        Text(
                            "Megjelenítési hiba: \$overlayErr",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error
                        )
                    }
                }
            }

            // STEP 3: SAFE BROWSER UPDATE
            val hasNewerVersion = remoteVersionCode != null && remoteVersionCode!! > BuildConfig.VERSION_CODE
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "3. Alkalmazás frissítése (telepített: v\${BuildConfig.VERSION_NAME})",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        "Elérhető verzió: v\${remoteVersionName ?: BuildConfig.VERSION_NAME}. A frissítést az app tölti le és indítja el — böngésző nélkül. Elsőre engedélyt kér az alkalmazások telepítésére; ha a Google figyelmeztet: További részletek → Telepítés mindenképp.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )

                    if (hasNewerVersion && remoteApkUrl != null) {
                        Text(
                            "Új verzió érhető el: v\$remoteVersionName" + (if (updateNotes != null) " — \$updateNotes" else ""),
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Medium,
                            color = MaterialTheme.colorScheme.primary
                        )
                        Button(
                            onClick = { scope.launch { downloadAndInstallUpdate(remoteApkUrl!!) } },
                            enabled = !checkingUpdate && !downloadingUpdate,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (downloadingUpdate) "Letöltés..." else "Frissítés letöltése és telepítése")
                        }
                        TextButton(
                            onClick = { openApkInBrowser(remoteApkUrl!!) },
                            enabled = !downloadingUpdate,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Ha nem megy: letöltés böngészőben")
                        }
                    } else if (hasNewerVersion && remoteApkUrl == null) {
                        Text(
                            "Új verzió érhető el (v\$remoteVersionName), de a szerveren nincs beállítva közvetlen APK letöltési link.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        OutlinedButton(
                            onClick = { scope.launch { checkForAppUpdate(silent = false) } },
                            enabled = !checkingUpdate,
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(if (checkingUpdate) "Ellenőrzés..." else "Frissítés ellenőrzése")
                        }
                        if (!hasNewerVersion && remoteApkUrl != null) {
                            OutlinedButton(
                                onClick = { scope.launch { downloadAndInstallUpdate(remoteApkUrl!!) } },
                                enabled = !checkingUpdate && !downloadingUpdate
                            ) {
                                Text(if (downloadingUpdate) "Letöltés..." else "Újratelepítés")
                            }
                        }
                    }

                    if (updateStatusMsg != null) {
                        Text(
                            updateStatusMsg!!,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                }
            }

            OutlinedButton(
                onClick = { isUnlocked = false },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Beállítások lezárása PIN-nel")
            }
        }

        if (!isUnlocked && errorMsg != null) {
            Text(errorMsg!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
fun PermissionRowButton(
    title: String,
    ok: Boolean,
    subtitle: String,
    onClick: () -> Unit
) {
    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Button(
            onClick = onClick,
            colors = if (ok) {
                ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.secondaryContainer,
                    contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                )
            } else {
                ButtonDefaults.buttonColors()
            },
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(if (ok) "✓ \$title (Bekapcsolva)" else "✗ \$title (Bekapcsolás)")
        }
        Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

class LockOverlayActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        // Teljes kepernyo: a rendszersavok alatti teruletet is fedje le, ne maradjon res.
        androidx.core.view.WindowCompat.setDecorFitsSystemWindows(window, false)
        runCatching {
            val bars = androidx.core.view.WindowInsetsControllerCompat(window, window.decorView)
            bars.hide(androidx.core.view.WindowInsetsCompat.Type.systemBars())
            bars.systemBarsBehavior =
                androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        renderOverlay(intent)
    }

    override fun onResume() {
        super.onResume()
        // Hívás közben a zároló képernyő tűnjön el, hogy a telefon használható legyen.
        if (PolicyRepository.isCallExempt(this)) {
            finish()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        renderOverlay(intent)
    }

    private fun renderOverlay(intent: Intent) {
        val reason = intent.getStringExtra("BLOCK_REASON") ?: "A készülék vagy alkalmazás jelenleg zárolva van."
        setContent {
            MaterialTheme {
                Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
                    Column(
                        modifier = Modifier.fillMaxSize().padding(32.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text("GyerekZár — Zárolva", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(reason, style = MaterialTheme.typography.bodyLarge)
                        Spacer(modifier = Modifier.height(24.dp))

                        // Vészhívás: zárolás alatt is lehessen telefonálni.
                        val policyNow = PolicyRepository.currentPolicy
                        policyNow.emergencyContacts.forEach { contact ->
                            Button(
                                onClick = {
                                    PolicyRepository.startCallGrace(90)
                                    val dial = Intent(
                                        Intent.ACTION_DIAL,
                                        Uri.parse("tel:" + Uri.encode(contact.phone))
                                    ).apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK }
                                    runCatching { startActivity(dial) }
                                    finish()
                                },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Hívás: \${contact.label}")
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                        }
                        if (policyNow.allowDialerWhenLocked) {
                            Button(
                                onClick = {
                                    PolicyRepository.startCallGrace(90)
                                    val dial = Intent(Intent.ACTION_DIAL).apply {
                                        flags = Intent.FLAG_ACTIVITY_NEW_TASK
                                    }
                                    runCatching { startActivity(dial) }
                                    finish()
                                },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Telefon megnyitása")
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                        }

                        Button(onClick = {
                            val home = Intent(Intent.ACTION_MAIN).apply {
                                addCategory(Intent.CATEGORY_HOME)
                                flags = Intent.FLAG_ACTIVITY_NEW_TASK
                            }
                            startActivity(home)
                            finish()
                        }) {
                            Text("Vissza a kezdőképernyőre")
                        }
                    }
                }
            }
        }
    }
}
`,
    },
    {
      path: '.github/workflows/build-apk.yml',
      language: 'markdown',
      description: 'Automatikus felhős APK fordítás és nyilvános letöltési link készítése',
      content: `name: GyerekZar APK Build

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17
      - name: Configure Android SDK and accept licenses
        run: |
          SDK_DIR="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
          echo "ANDROID_HOME=$SDK_DIR" >> "$GITHUB_ENV"
          echo "ANDROID_SDK_ROOT=$SDK_DIR" >> "$GITHUB_ENV"
          SDKMANAGER=$(command -v sdkmanager || find "$SDK_DIR" -name sdkmanager -type f 2>/dev/null | head -n 1 || true)
          if [ -n "$SDKMANAGER" ]; then
            yes | "$SDKMANAGER" --licenses >/dev/null 2>&1 || true
            "$SDKMANAGER" "platform-tools" "platforms;android-35" "build-tools;35.0.0" || true
          fi
      - uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: 8.9
      - name: Build Debug APK (közvetlen telepítéshez)
        run: |
          gradle assembleDebug
          cp app/build/outputs/apk/debug/app-debug.apk gyerekzar.apk
      - uses: actions/upload-artifact@v4
        with:
          name: GyerekZar-APK
          path: gyerekzar.apk
      - name: Publish public direct APK download link
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        run: |
          gh release upload latest gyerekzar.apk --clobber || gh release create latest gyerekzar.apk --title "GyerekZar Android APK" --notes "Play Aruhaz nelkuli telepito" --latest
`,
    },
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Lépésről lépésre útmutató APK fordításhoz, Play Store nélküli telepítéshez és több gyerek telefon párosításához',
      content: `# GyerekZár Android APK — Telepítés és Többeszközös Párosítás

Ez a projekt egy teljes, Google Play Services és Google Cloud függőségtől mentes Android szülői felügyeleti alkalmazás forráskódja. Párosítás után **internet nélkül (lokálisan) is betartja** a tiltott appokat, az esti zárat és a napi időkorlátokat; internetkapcsolat esetén pedig élőben szinkronizál a szülői szervereddel (\`${serverBaseUrl}\`).

## 1. Közvetlen APK letöltési link létrehozása (ingyenes GitHub fiókkal)

1. Töltsd fel ezt a mappát egy GitHub tárolóba (\`main\` ágra).
2. A GitHub **Actions** ~2 perc alatt automatikusan lefordítja a \`gyerekzar.apk\` fájlt és létrehozza a **Releases** kiadást.
3. A letöltési link:
   \`https://github.com/<felhasznalonev>/<repo-neve>/releases/latest/download/gyerekzar.apk\`
4. Ezt a linket állítsd be a \`PUBLIC_APK_URL\` környezeti változóba a szülői szervereden (pl. Render.com-on), így az alkalmazáson belüli frissítés is automatikusan működik.

*(Alternatíva saját számítógépen: nyisd meg a mappát Android Studio-ban → **Build → Build APK(s)** → \`app/build/outputs/apk/debug/app-debug.apk\`.)*

## 2. Telepítés és Párosítás több gyerek telefonjára (Play Store nélkül)

1. A szülői webes felületen regisztrálj egy saját PIN-kódot, majd vedd fel minden gyereked telefonját az **Új gyerek telefon** gombbal. Mindegyik gyerek telefon kap egy egyedi **6 jegyű összekapcsoló kódot** (pl. \`482910\`).
2. Nyisd meg a kész \`gyerekzar.apk\` fájlt a gyerek telefonján, és engedélyezd az **Ismeretlen alkalmazások telepítését**.
3. Nyisd meg a **GyerekZár** alkalmazást a gyerek telefonján:
   - Állíts be helyi szülői PIN-kódot a telefonon.
   - Írd be a szülői felületről leolvasott **6 jegyű kódot**, majd koppints az **Összekapcsolás** gombra.
   - Engedélyezd a **4 rendszerjogosultságot** (Megjelenítés más appok felett, Alkalmazásfigyelő / Kisegítő lehetőségek, Eszközadminisztrátor, Használati adatok hozzáférés) és ajánlottként az **Akkumulátor: Korlátlan** módot.
`,
    },
  ];
}

export async function buildAndroidProjectZip(rawServerUrl: string): Promise<Buffer> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const files = generateAndroidProjectFiles(rawServerUrl);
  for (const file of files) {
    zip.file(`GyerekZar-Android/${file.path}`, file.content);
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
