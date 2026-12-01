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
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "1.1.0"

        buildConfigField("String", "SERVER_HTTP_URL", "\\"${serverBaseUrl}\\"")
        buildConfigField("String", "SERVER_WS_URL", "\\"${wsBaseUrl}/ws\\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isMinifyEnabled = false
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
    <uses-permission
        android:name="android.permission.PACKAGE_USAGE_STATS"
        tools:ignore="ProtectedPermissions" />
    <uses-permission
        android:name="android.permission.QUERY_ALL_PACKAGES"
        tools:ignore="QueryAllPackagesPermission" />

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
            android:launchMode="singleInstance"
            android:showOnLockScreen="true" />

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

        <receiver
            android:name=".BootReceiver"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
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
      path: 'app/src/main/res/xml/accessibility_service_config.xml',
      language: 'xml',
      description: 'AccessibilityService figyelési szabályzat előtér-alkalmazásokhoz',
      content: `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagDefault"
    android:canRetrieveWindowContent="false"
    android:description="@string/accessibility_service_desc"
    android:notificationTimeout="100" />
`,
    },
    {
      path: 'app/src/main/java/hu/gyerekzar/parental/PolicyModels.kt',
      language: 'kotlin',
      description: 'Többeszközös szabályzatmodellek, párosító kód tárolás és szűrőlogika',
      content: `package hu.gyerekzar.parental

import android.content.Context
import org.json.JSONObject
import java.util.Calendar

data class AppRuleItem(
    val packageName: String,
    val appName: String,
    val status: String, // "allowed" | "blocked" | "limited"
    val dailyLimitMinutes: Int,
    val usedMinutesToday: Int
)

data class ParentalPolicy(
    val deviceId: String = "",
    val deviceName: String = "Gyerek telefon",
    val isRemoteLocked: Boolean = false,
    val lockUntilMs: Long = 0L,
    val lockReason: String = "A készülék zárolva van a szülő által.",
    val dailyLimitMinutes: Int = 120,
    val usedTodayMinutes: Int = 0,
    val bedtimeEnabled: Boolean = true,
    val bedtimeStart: String = "21:00",
    val bedtimeEnd: String = "07:00",
    val apps: List<AppRuleItem> = emptyList()
) {
    fun isDeviceBlockedNow(): String? {
        val now = System.currentTimeMillis()
        if (isRemoteLocked && (lockUntilMs == 0L || now < lockUntilMs)) {
            return lockReason
        }
        if (usedTodayMinutes >= dailyLimitMinutes) {
            return "A napi $dailyLimitMinutes perces képernyőidő-keret elfogyott."
        }
        if (bedtimeEnabled && isInBedtimeWindow()) {
            return "Esti pihenőidő aktív ($bedtimeStart – $bedtimeEnd)."
        }
        return null
    }

    fun isPackageBlocked(packageName: String): String? {
        if (packageName.startsWith("hu.gyerekzar.parental") || packageName == "com.android.systemui") {
            return null
        }
        val deviceReason = isDeviceBlockedNow()
        if (deviceReason != null) return deviceReason

        val rule = apps.find { it.packageName == packageName } ?: return null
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

    @Volatile
    var currentPolicy: ParentalPolicy = ParentalPolicy()
        private set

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
        val raw = prefs.getString(KEY_JSON, null) ?: return currentPolicy
        currentPolicy = parseDeviceJson(JSONObject(raw))
        return currentPolicy
    }

    fun updateFromFamilyPayload(context: Context, familyPayload: JSONObject): ParentalPolicy? {
        val pairingCode = getPairingCode(context) ?: return null
        val devicesArr = familyPayload.optJSONArray("devices") ?: return null
        for (i in 0 until devicesArr.length()) {
            val dev = devicesArr.getJSONObject(i)
            if (dev.optString("pairingCode") == pairingCode) {
                val parsed = parseDeviceJson(dev)
                currentPolicy = parsed
                context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                    .edit()
                    .putString(KEY_JSON, dev.toString())
                    .apply()
                return parsed
            }
        }
        return null
    }

    fun updateFromDeviceJson(context: Context, rawJson: String): ParentalPolicy {
        val parsed = parseDeviceJson(JSONObject(rawJson))
        currentPolicy = parsed
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_JSON, rawJson)
            .apply()
        return parsed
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
        return ParentalPolicy(
            deviceId = root.optString("id", ""),
            deviceName = root.optString("deviceName", "Gyerek telefon"),
            isRemoteLocked = remoteLock.optBoolean("isLocked", false),
            lockUntilMs = remoteLock.optLong("lockUntil", 0L),
            lockReason = remoteLock.optString("reason", "Szülői távoli zárolás aktív."),
            dailyLimitMinutes = schedule.optInt("dailyScreenTimeLimitMinutes", 120),
            usedTodayMinutes = schedule.optInt("usedScreenTimeTodayMinutes", 0),
            bedtimeEnabled = schedule.optBoolean("bedtimeEnabled", true),
            bedtimeStart = schedule.optString("bedtimeStart", "21:00"),
            bedtimeEnd = schedule.optString("bedtimeEnd", "07:00"),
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
import android.view.accessibility.AccessibilityEvent

class AppBlockerAccessibilityService : AccessibilityService() {

    override fun onServiceConnected() {
        super.onServiceConnected()
        PolicyRepository.load(this)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return

        val policy = PolicyRepository.currentPolicy
        val blockReason = policy.isPackageBlocked(pkg)
        if (blockReason != null) {
            val lockIntent = Intent(this, LockOverlayActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                putExtra("BLOCK_REASON", blockReason)
                putExtra("BLOCKED_PACKAGE", pkg)
            }
            startActivity(lockIntent)
        }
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
      description: 'WebSocket + REST háttérszolgáltatás párosító kóddal többeszközös távoli zároláshoz',
      content: `package hu.gyerekzar.parental

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import kotlinx.coroutines.*
import okhttp3.*
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class RemoteSyncService : Service() {
    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())
    private val client = OkHttpClient.Builder()
        .pingInterval(25, TimeUnit.SECONDS)
        .build()
    private var webSocket: WebSocket? = null

    override fun onCreate() {
        super.onCreate()
        PolicyRepository.load(this)
        startForegroundNotification()
        connectWebSocket()
        startHeartbeatLoop()
    }

    private fun startForegroundNotification() {
        val channelId = "gyerekzar_sync"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "GyerekZár Védelem",
                NotificationManager.IMPORTANCE_LOW
            )
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
        val notification = Notification.Builder(this, channelId)
            .setContentTitle("GyerekZár aktív")
            .setContentText("Szülői felügyelet és távoli zárolás figyelése fut.")
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .build()
        startForeground(1001, notification)
    }

    private fun connectWebSocket() {
        val request = Request.Builder().url(BuildConfig.SERVER_WS_URL).build()
        webSocket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onMessage(ws: WebSocket, text: String) {
                runCatching {
                    val envelope = JSONObject(text)
                    val payload = envelope.optJSONObject("payload") ?: return
                    val updated = PolicyRepository.updateFromFamilyPayload(
                        this@RemoteSyncService,
                        payload
                    ) ?: return
                    if (updated.isRemoteLocked) {
                        DeviceAdminReceiver.lockScreenNow(this@RemoteSyncService)
                        val intent = Intent(this@RemoteSyncService, LockOverlayActivity::class.java).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                            putExtra("BLOCK_REASON", updated.lockReason)
                        }
                        startActivity(intent)
                    }
                }
            }

            override fun onFailure(ws: WebSocket, t: Throwable, response: Response?) {
                scope.launch {
                    delay(5000)
                    connectWebSocket()
                }
            }
        })
    }

    private fun startHeartbeatLoop() {
        scope.launch {
            while (isActive) {
                val code = PolicyRepository.getPairingCode(this@RemoteSyncService)
                if (!code.isNullOrBlank()) {
                    runCatching {
                        val req = Request.Builder()
                            .url("\${BuildConfig.SERVER_HTTP_URL}/api/device/single?pairingCode=\$code")
                            .get()
                            .build()
                        client.newCall(req).execute().use { resp ->
                            val body = resp.body?.string()
                            if (resp.isSuccessful && body != null) {
                                val updated = PolicyRepository.updateFromDeviceJson(this@RemoteSyncService, body)
                                if (updated.isRemoteLocked) {
                                    DeviceAdminReceiver.lockScreenNow(this@RemoteSyncService)
                                }
                            }
                        }
                    }
                }
                delay(30_000)
            }
        }
    }

    override fun onDestroy() {
        webSocket?.close(1000, "Service stopped")
        scope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            val svc = Intent(context, RemoteSyncService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(svc)
            } else {
                context.startService(svc)
            }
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

import android.app.admin.DevicePolicyManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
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
                        onOpenUsageAccess = {
                            startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                        }
                    )
                }
            }
        }
    }
}

@Composable
fun GyerekZarHomeScreen(
    onRequestDeviceAdmin: () -> Unit,
    onOpenAccessibility: () -> Unit,
    onOpenUsageAccess: () -> Unit
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    var isPinConfigured by remember { mutableStateOf(PinSecurityManager.isPinConfigured(context)) }
    var isUnlocked by remember { mutableStateOf(false) }
    var pairingCode by remember { mutableStateOf(PolicyRepository.getPairingCode(context) ?: "") }
    var pinInput by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var savedMsg by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text("GyerekZár — Szülői Felügyelet", style = MaterialTheme.typography.headlineSmall)

        if (!isPinConfigured) {
            Text("1. lépés: Állítson be egy 4–8 számjegyű helyi szülői PIN-kódot ezen a telefonon.")
            OutlinedTextField(
                value = pinInput,
                onValueChange = { pinInput = it },
                label = { Text("Új szülői PIN-kód") },
                visualTransformation = PasswordVisualTransformation()
            )
            Button(onClick = {
                if (PinSecurityManager.setPin(context, pinInput)) {
                    isPinConfigured = true
                    isUnlocked = true
                    pinInput = ""
                    errorMsg = null
                } else {
                    errorMsg = "A PIN-kódnak 4–8 számjegyből kell állnia."
                }
            }) {
                Text("PIN mentése")
            }
        } else if (!isUnlocked) {
            Text("Adja meg a szülői PIN-kódot a telefon beállításainak eléréséhez.")
            OutlinedTextField(
                value = pinInput,
                onValueChange = { pinInput = it },
                label = { Text("Szülői PIN") },
                visualTransformation = PasswordVisualTransformation()
            )
            Button(onClick = {
                if (PinSecurityManager.verifyPin(context, pinInput)) {
                    isUnlocked = true
                    pinInput = ""
                    errorMsg = null
                } else {
                    errorMsg = "Hibás PIN-kód."
                }
            }) {
                Text("Belépés")
            }
        } else {
            Text("2. lépés: Párosítás a szülői felülettel", style = MaterialTheme.typography.titleMedium)
            OutlinedTextField(
                value = pairingCode,
                onValueChange = { pairingCode = it },
                label = { Text("6 jegyű párosító kód (a szülői felületről)") }
            )
            Button(onClick = {
                PolicyRepository.setPairingCode(context, pairingCode)
                savedMsg = "Párosító kód elmentve ($pairingCode). A szinkronizálás elindult."
            }) {
                Text("Készülék összekapcsolása")
            }

            if (savedMsg != null) {
                Text(savedMsg!!, color = MaterialTheme.colorScheme.primary)
            }

            val policy = PolicyRepository.currentPolicy
            Text("Készülék: \${policy.deviceName} · Limit: \${policy.dailyLimitMinutes} perc")

            HorizontalDivider()
            Text("3. lépés: Kötelező Android jogosultságok:", style = MaterialTheme.typography.titleMedium)

            Button(onClick = onRequestDeviceAdmin, modifier = Modifier.fillMaxWidth()) {
                Text("1. Eszközadminisztrátor engedélyezése")
            }
            Button(onClick = onOpenAccessibility, modifier = Modifier.fillMaxWidth()) {
                Text("2. Kisegítő lehetőségek (App-szűrő) bekapcsolása")
            }
            Button(onClick = onOpenUsageAccess, modifier = Modifier.fillMaxWidth()) {
                Text("3. Használati adatok hozzáférés engedélyezése")
            }
            OutlinedButton(onClick = { isUnlocked = false }, modifier = Modifier.fillMaxWidth()) {
                Text("Szülői felület lezárása")
            }
        }

        if (errorMsg != null) {
            Text(errorMsg!!, color = MaterialTheme.colorScheme.error)
        }
    }
}

class LockOverlayActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val reason = intent.getStringExtra("BLOCK_REASON") ?: "A készülék jelenleg zárolva van."
        setContent {
            MaterialTheme {
                Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
                    Column(
                        modifier = Modifier.fillMaxSize().padding(32.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text("Készülék zárolva", style = MaterialTheme.typography.headlineMedium)
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(reason, style = MaterialTheme.typography.bodyLarge)
                        Spacer(modifier = Modifier.height(24.dp))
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
          cp app/build/outputs/apk/debug/app-debug.apk GyerekZar.apk
      - uses: actions/upload-artifact@v4
        with:
          name: GyerekZar-APK
          path: GyerekZar.apk
      - name: Publish public direct APK download link
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        run: |
          gh release upload latest GyerekZar.apk --clobber || gh release create latest GyerekZar.apk --title "GyerekZar Android APK" --notes "Play Aruhaz nelkuli telepito" --latest
`,
    },
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Lépésről lépésre útmutató APK fordításhoz, Play Store nélküli telepítéshez és több gyerek telefon párosításához',
      content: `# GyerekZár Android APK — Telepítés és Többeszközös Párosítás

Ez a projekt egy teljes, Google Play Services és Play Store regisztrációtól független Android szülői felügyeleti alkalmazás forráskódja, amely közvetlenül a GyerekZár szervereddel (\`${serverBaseUrl}\`) szinkronizál.

## 1. Közvetlen nyilvános APK letöltési link létrehozása (egyszeri lépés a tulajdonosnak)

1. Töltsd fel ezt a mappát egy új, nyilvános GitHub tárolóba (\`main\` ágra).
2. A GitHub **Actions** 2 perc alatt automatikusan lefordítja a \`GyerekZar.apk\` fájlt és létrehozza a **Releases** kiadást.
3. A szülőknek szóló, bejelentkezés nélkül kattintható közvetlen letöltési link ez lesz:
   \`https://github.com/<felhasznalonev>/<repo-neve>/releases/latest/download/GyerekZar.apk\`
4. Ezt a linket mentsd el a GyerekZár webes felületen a **Telepítés és letöltés** fül alján (vagy a \`PUBLIC_APK_URL\` környezeti változóba), így a szülők már csak egyetlen letöltő gombot látnak!

*(Alternatíva saját számítógépen: nyisd meg a mappát Android Studio-ban → **Build → Build APK(s)** → \`app/build/outputs/apk/debug/app-debug.apk\`.)*

## 2. Telepítés és Párosítás több gyerek telefonjára (Play Store nélkül)

1. A szülői webes felületen regisztrálj egy saját PIN-kódot, majd vedd fel minden gyereked telefonját az **Új gyerek telefon** gombbal. Mindegyik gyerek telefon kap egy egyedi **6 jegyű összekapcsoló kódot** (pl. \`482910\`).
2. Nyisd meg a kész \`.apk\` fájlt a gyerek telefonján, és engedélyezd az **Ismeretlen alkalmazások telepítését**.
3. Nyisd meg a **GyerekZár** alkalmazást a gyerek telefonján:
   - Állíts be helyi szülői PIN-kódot a telefonon.
   - Írd be a szülői felületről leolvasott **6 jegyű kódot**, majd koppints a **Készülék összekapcsolása** gombra.
   - Engedélyezd a 3 rendszerjogosultságot (Eszközadminisztrátor, Kisegítő lehetőségek, Használati adatok).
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
