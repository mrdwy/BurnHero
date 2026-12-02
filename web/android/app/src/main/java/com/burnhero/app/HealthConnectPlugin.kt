package com.burnhero.app

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import androidx.activity.result.ActivityResultLauncher
import androidx.core.content.ContextCompat
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.BodyFatRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.coroutines.resume
import kotlin.math.max
import kotlin.math.roundToInt

@CapacitorPlugin(
    name = "HealthConnect",
    permissions = [
        Permission(strings = [Manifest.permission.ACTIVITY_RECOGNITION], alias = "activity")
    ]
)
class HealthConnectPlugin : Plugin(), SensorEventListener {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var permissionLauncher: ActivityResultLauncher<Set<String>>? = null
    private var pendingPermissionCall: PluginCall? = null
    private var sensorManager: SensorManager? = null
    private var stepSensor: Sensor? = null

    private val hcPermissions = setOf(
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(DistanceRecord::class),
        HealthPermission.getReadPermission(HeartRateRecord::class),
        HealthPermission.getReadPermission(SleepSessionRecord::class),
        HealthPermission.getReadPermission(WeightRecord::class),
        HealthPermission.getReadPermission(BodyFatRecord::class),
    )

    override fun load() {
        super.load()
        sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        stepSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
        if (hasActivityPermission()) {
            startLiveStepTracking()
        }

        val act = activity ?: return
        permissionLauncher = act.registerForActivityResult(
            PermissionController.createRequestPermissionResultContract()
        ) { granted ->
            val call = pendingPermissionCall
            pendingPermissionCall = null
            if (call != null) {
                val ret = JSObject()
                val arr = JSArray()
                granted.forEach { arr.put(it) }
                ret.put("granted", arr)
                ret.put("hasAnyGranted", granted.isNotEmpty())
                ret.put("allGranted", granted.containsAll(hcPermissions))
                call.resolve(ret)
            }
        }
    }

    override fun handleOnResume() {
        super.handleOnResume()
        if (hasActivityPermission()) {
            startLiveStepTracking()
        }
    }

    override fun handleOnDestroy() {
        try {
            sensorManager?.unregisterListener(this)
        } catch (_: Exception) {}
        scope.cancel()
        super.handleOnDestroy()
    }

    fun notifySharedImagesAvailable() {
        notifyListeners("sharedImages", JSObject().put("ready", true), true)
    }

    @PluginMethod
    fun consumeSharedImages(call: PluginCall) {
        val list = SharedImageHolder.consume()
        val arr = JSArray()
        list.forEach { arr.put(it) }
        call.resolve(JSObject().put("images", arr))
    }

    private fun hasActivityPermission(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return true
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACTIVITY_RECOGNITION
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun startLiveStepTracking() {
        val sm = sensorManager ?: return
        val sensor = stepSensor ?: return
        try {
            sm.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL)
        } catch (_: Exception) {}
    }

    override fun onSensorChanged(event: SensorEvent?) {
        if (event?.sensor?.type == Sensor.TYPE_STEP_COUNTER && event.values.isNotEmpty()) {
            recordHardwareStepSample(event.values[0])
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    @Synchronized
    private fun recordHardwareStepSample(rawTotalSinceBoot: Float): Int {
        val zone = ZoneId.systemDefault()
        val today = LocalDate.now(zone)
        val todayStr = today.format(DateTimeFormatter.ISO_LOCAL_DATE)
        val startOfDayMs = today.atStartOfDay(zone).toInstant().toEpochMilli()
        val bootTimeMs = System.currentTimeMillis() - SystemClock.elapsedRealtime()
        val bootedToday = bootTimeMs >= startOfDayMs - 60_000L

        val prefs = context.getSharedPreferences("burnhero_pedometer", Context.MODE_PRIVATE)
        val savedDate = prefs.getString("date", null)
        var baseRaw = prefs.getFloat("base_raw", rawTotalSinceBoot)
        var carried = prefs.getInt("carried", 0)
        val lastRaw = prefs.getFloat("last_raw", rawTotalSinceBoot)

        if (savedDate != todayStr) {
            carried = 0
            baseRaw = if (bootedToday) 0f else rawTotalSinceBoot
        } else if (rawTotalSinceBoot + 5f < lastRaw) {
            // 手机在今天中途重启过，累加重启前已走的步数
            carried += max(0, (lastRaw - baseRaw).roundToInt())
            baseRaw = 0f
        }

        val todaySteps = carried + max(0, (rawTotalSinceBoot - baseRaw).roundToInt())
        prefs.edit()
            .putString("date", todayStr)
            .putFloat("base_raw", baseRaw)
            .putInt("carried", carried)
            .putFloat("last_raw", rawTotalSinceBoot)
            .putInt("today_steps", todaySteps)
            .apply()
        return todaySteps
    }

    private suspend fun readOneShotHardwareSensorSteps(): Int? {
        if (!hasActivityPermission()) return null
        val sm = sensorManager ?: return null
        val sensor = stepSensor ?: return null
        val raw = withTimeoutOrNull(900L) {
            suspendCancellableCoroutine<Float?> { cont ->
                val listener = object : SensorEventListener {
                    override fun onSensorChanged(event: SensorEvent?) {
                        sm.unregisterListener(this)
                        if (cont.isActive) {
                            cont.resume(event?.values?.firstOrNull())
                        }
                    }

                    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
                }
                val ok = sm.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_FASTEST)
                if (!ok && cont.isActive) {
                    cont.resume(null)
                }
                cont.invokeOnCancellation {
                    sm.unregisterListener(listener)
                }
            }
        }
        if (raw != null) {
            return recordHardwareStepSample(raw)
        }
        val prefs = context.getSharedPreferences("burnhero_pedometer", Context.MODE_PRIVATE)
        val todayStr = LocalDate.now(ZoneId.systemDefault()).format(DateTimeFormatter.ISO_LOCAL_DATE)
        return if (prefs.getString("date", null) == todayStr) prefs.getInt("today_steps", 0) else null
    }

    /**
     * 读取小米 MIUI / HyperOS 系统内置计步数据库（包含安装 App 之前今天 00:00 起的完整历史步数）
     */
    private fun queryMiuiSystemStepsToday(): Int? {
        return try {
            val zone = ZoneId.systemDefault()
            val startOfDayMs = LocalDate.now(zone).atStartOfDay(zone).toInstant().toEpochMilli()
            val nowMs = System.currentTimeMillis()
            val uri = Uri.parse("content://com.miui.providers.steps/item")
            context.contentResolver.query(
                uri,
                arrayOf("_begin_time", "_end_time", "_steps"),
                "_begin_time >= ? AND _end_time <= ?",
                arrayOf(startOfDayMs.toString(), nowMs.toString()),
                null
            )?.use { cursor ->
                val stepIdx = cursor.getColumnIndex("_steps")
                if (stepIdx < 0) return null
                var sum = 0
                while (cursor.moveToNext()) {
                    sum += cursor.getInt(stepIdx).coerceAtLeast(0)
                }
                sum
            }
        } catch (_: Exception) {
            null
        }
    }

    private suspend fun readBestLocalDeviceSteps(): Pair<Int, String>? {
        val miuiSteps = queryMiuiSystemStepsToday()
        val sensorSteps = readOneShotHardwareSensorSteps()
        val best = listOfNotNull(miuiSteps, sensorSteps).maxOrNull() ?: return null
        if (best <= 0 && miuiSteps == null && sensorSteps == null) return null
        val label = if (miuiSteps != null && (sensorSteps == null || miuiSteps >= sensorSteps)) {
            "手机自带计步"
        } else {
            "手机传感器计步"
        }
        return Pair(best, label)
    }

    @PluginMethod
    fun readDeviceSteps(call: PluginCall) {
        val promptPermission = call.getBoolean("promptPermission", false) ?: false
        if (!hasActivityPermission() && promptPermission && stepSensor != null) {
            requestPermissionForAlias("activity", call, "onStepPermCallback")
            return
        }
        resolveDeviceSteps(call)
    }

    @PermissionCallback
    private fun onStepPermCallback(call: PluginCall) {
        if (getPermissionState("activity") == PermissionState.GRANTED) {
            startLiveStepTracking()
        }
        resolveDeviceSteps(call)
    }

    private fun resolveDeviceSteps(call: PluginCall) {
        scope.launch {
            val pair = readBestLocalDeviceSteps()
            val ret = JSObject()
            ret.put("permissionGranted", hasActivityPermission())
            ret.put("hasStepSensor", stepSensor != null)
            if (pair != null) {
                ret.put("steps", pair.first)
                ret.put("source", pair.second)
            } else {
                ret.put("steps", 0)
            }
            call.resolve(ret)
        }
    }

    private fun mapSourceLabel(pkg: String): String {
        return when {
            pkg.contains("huawei", ignoreCase = true) -> "华为运动健康"
            pkg.contains("mi.health", ignoreCase = true) || pkg.contains("xiaomi", ignoreCase = true) -> "小米运动健康"
            pkg.contains("zepp", ignoreCase = true) || pkg.contains("huami", ignoreCase = true) -> "Zepp"
            pkg.contains("heytap", ignoreCase = true) || pkg.contains("oppo", ignoreCase = true) || pkg.contains("coloros", ignoreCase = true) -> "OPPO健康"
            pkg.contains("samsung", ignoreCase = true) || pkg.contains("shealth", ignoreCase = true) -> "三星健康"
            pkg.contains("google.android.apps.fitness", ignoreCase = true) -> "Google Fit"
            else -> pkg
        }
    }

    @PluginMethod
    fun checkAvailability(call: PluginCall) {
        val ctx = context
        val sdkStatus = HealthConnectClient.getSdkStatus(ctx)
        if (sdkStatus != HealthConnectClient.SDK_AVAILABLE) {
            val ret = JSObject()
            ret.put(
                "status",
                if (sdkStatus == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) "update_required" else "unavailable"
            )
            ret.put("sdkStatus", sdkStatus)
            ret.put("hasAnyGranted", false)
            ret.put("allGranted", false)
            ret.put("activityPermissionGranted", hasActivityPermission())
            call.resolve(ret)
            return
        }
        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(ctx)
                val granted = client.permissionController.getGrantedPermissions()
                val matched = granted.intersect(hcPermissions)
                val arr = JSArray()
                matched.forEach { arr.put(it) }
                val ret = JSObject()
                ret.put("status", "available")
                ret.put("sdkStatus", sdkStatus)
                ret.put("granted", arr)
                ret.put("hasAnyGranted", matched.isNotEmpty())
                ret.put("allGranted", matched.size == hcPermissions.size)
                ret.put("activityPermissionGranted", hasActivityPermission())
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject("读取 Health Connect 状态失败: ${e.message}", e)
            }
        }
    }

    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        // 先确保计步传感器权限已开启（如尚未开启）
        if (!hasActivityPermission() && stepSensor != null) {
            requestPermissionForAlias("activity", call, "afterActivityThenHcPerm")
            return
        }
        launchHcPermissionSheet(call)
    }

    @PermissionCallback
    private fun afterActivityThenHcPerm(call: PluginCall) {
        if (getPermissionState("activity") == PermissionState.GRANTED) {
            startLiveStepTracking()
        }
        launchHcPermissionSheet(call)
    }

    private fun launchHcPermissionSheet(call: PluginCall) {
        val ctx = context
        val sdkStatus = HealthConnectClient.getSdkStatus(ctx)
        if (sdkStatus != HealthConnectClient.SDK_AVAILABLE) {
            // 即使没有 Health Connect，只要手机计步可用也视为可同步本地步数
            if (hasActivityPermission() || queryMiuiSystemStepsToday() != null) {
                val ret = JSObject()
                ret.put("granted", JSArray())
                ret.put("hasAnyGranted", true)
                ret.put("allGranted", false)
                call.resolve(ret)
                return
            }
            call.reject("当前系统未启用 Health Connect（健康数据共享）")
            return
        }
        val launcher = permissionLauncher
        if (launcher == null) {
            call.reject("权限请求器未就绪，请重启应用重试")
            return
        }
        activity?.runOnUiThread {
            try {
                pendingPermissionCall = call
                launcher.launch(hcPermissions)
            } catch (e: Exception) {
                pendingPermissionCall = null
                call.reject("无法拉起系统健康数据授权页: ${e.message}", e)
            }
        } ?: call.reject("界面未就绪")
    }

    @PluginMethod
    fun openSettings(call: PluginCall) {
        val ctx = context
        try {
            val intent = Intent("android.health.connect.action.HEALTH_HOME_SETTINGS").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            try {
                ctx.startActivity(intent)
            } catch (_: Exception) {
                val fallback = Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                ctx.startActivity(fallback)
            }
            call.resolve(JSObject().put("ok", true))
        } catch (e: Exception) {
            call.reject("无法打开健康数据共享设置: ${e.message}", e)
        }
    }

    @PluginMethod
    fun syncToday(call: PluginCall) {
        val ctx = context
        scope.launch {
            try {
                val zone = ZoneId.systemDefault()
                val today = LocalDate.now(zone)
                val startOfDay = today.atStartOfDay(zone).toInstant()
                val now = Instant.now()
                val timeFmt = DateTimeFormatter.ofPattern("HH:mm").withZone(zone)
                val dateFmt = DateTimeFormatter.ofPattern("yyyy-MM-dd").withZone(zone)

                val sources = linkedSetOf<String>()
                val out = JSObject()
                out.put("date", today.format(DateTimeFormatter.ISO_LOCAL_DATE))

                var hcSteps: Int? = null

                if (HealthConnectClient.getSdkStatus(ctx) == HealthConnectClient.SDK_AVAILABLE) {
                    val client = HealthConnectClient.getOrCreate(ctx)
                    val granted = client.permissionController.getGrantedPermissions()

                    // 1. Health Connect 今日步数
                    if (granted.contains(HealthPermission.getReadPermission(StepsRecord::class))) {
                        val stepRecords = client.readRecords(
                            ReadRecordsRequest(
                                recordType = StepsRecord::class,
                                timeRangeFilter = TimeRangeFilter.between(startOfDay, now)
                            )
                        ).records
                        stepRecords.forEach { sources.add(mapSourceLabel(it.metadata.dataOrigin.packageName)) }

                        var stepsTotal: Long? = try {
                            client.aggregate(
                                AggregateRequest(
                                    metrics = setOf(StepsRecord.COUNT_TOTAL),
                                    timeRangeFilter = TimeRangeFilter.between(startOfDay, now)
                                )
                            )[StepsRecord.COUNT_TOTAL]
                        } catch (_: Exception) {
                            null
                        }
                        if ((stepsTotal == null || stepsTotal == 0L) && stepRecords.isNotEmpty()) {
                            stepsTotal = stepRecords
                                .groupBy { it.metadata.dataOrigin.packageName }
                                .values
                                .maxOfOrNull { list -> list.sumOf { it.count } }
                        }
                        if (stepsTotal != null && stepsTotal > 0L) {
                            hcSteps = stepsTotal.toInt()
                        }
                    }

                    // 2. 今日活动消耗热量 (kcal)
                    if (granted.contains(HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class))) {
                        val activeKcal = try {
                            client.aggregate(
                                AggregateRequest(
                                    metrics = setOf(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL),
                                    timeRangeFilter = TimeRangeFilter.between(startOfDay, now)
                                )
                            )[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories
                        } catch (_: Exception) {
                            null
                        }
                        if (activeKcal != null && activeKcal > 0.5) {
                            out.put("active_kcal", activeKcal.roundToInt())
                        }
                    }

                    // 3. 今日距离 (km)
                    if (granted.contains(HealthPermission.getReadPermission(DistanceRecord::class))) {
                        val distKm = try {
                            client.aggregate(
                                AggregateRequest(
                                    metrics = setOf(DistanceRecord.DISTANCE_TOTAL),
                                    timeRangeFilter = TimeRangeFilter.between(startOfDay, now)
                                )
                            )[DistanceRecord.DISTANCE_TOTAL]?.inKilometers
                        } catch (_: Exception) {
                            null
                        }
                        if (distKm != null && distKm > 0.01) {
                            out.put("distance_km", (distKm * 100.0).roundToInt() / 100.0)
                        }
                    }

                    // 4. 今日平均心率 (bpm)
                    if (granted.contains(HealthPermission.getReadPermission(HeartRateRecord::class))) {
                        val avgHr = try {
                            client.aggregate(
                                AggregateRequest(
                                    metrics = setOf(HeartRateRecord.BPM_AVG),
                                    timeRangeFilter = TimeRangeFilter.between(startOfDay, now)
                                )
                            )[HeartRateRecord.BPM_AVG]
                        } catch (_: Exception) {
                            null
                        }
                        if (avgHr != null && avgHr > 0L) {
                            out.put("avg_heart_rate", avgHr.toInt())
                        }
                    }

                    // 5. 昨晚睡眠
                    if (granted.contains(HealthPermission.getReadPermission(SleepSessionRecord::class))) {
                        val sleepWindowStart = today.minusDays(1).atTime(18, 0).atZone(zone).toInstant()
                        val sleepWindowEnd = if (now.isBefore(today.atTime(16, 0).atZone(zone).toInstant())) {
                            now
                        } else {
                            today.atTime(16, 0).atZone(zone).toInstant()
                        }
                        if (sleepWindowEnd.isAfter(sleepWindowStart)) {
                            val sessions = client.readRecords(
                                ReadRecordsRequest(
                                    recordType = SleepSessionRecord::class,
                                    timeRangeFilter = TimeRangeFilter.between(sleepWindowStart, sleepWindowEnd)
                                )
                            ).records
                            if (sessions.isNotEmpty()) {
                                sessions.forEach { sources.add(mapSourceLabel(it.metadata.dataOrigin.packageName)) }
                                val bestGroup = sessions
                                    .groupBy { it.metadata.dataOrigin.packageName }
                                    .values
                                    .maxByOrNull { list ->
                                        list.sumOf { Duration.between(it.startTime, it.endTime).toMinutes() }
                                    } ?: sessions

                                val firstBed = bestGroup.minOf { it.startTime }
                                val lastWake = bestGroup.maxOf { it.endTime }
                                var deepMin = 0L
                                var lightMin = 0L
                                var remMin = 0L
                                var awakeMin = 0L
                                var totalSessionMin = 0L

                                for (s in bestGroup) {
                                    totalSessionMin += Duration.between(s.startTime, s.endTime).toMinutes().coerceAtLeast(0L)
                                    for (st in s.stages) {
                                        val mins = Duration.between(st.startTime, st.endTime).toMinutes().coerceAtLeast(0L)
                                        when (st.stage) {
                                            SleepSessionRecord.STAGE_TYPE_DEEP -> deepMin += mins
                                            SleepSessionRecord.STAGE_TYPE_LIGHT,
                                            SleepSessionRecord.STAGE_TYPE_SLEEPING -> lightMin += mins
                                            SleepSessionRecord.STAGE_TYPE_REM -> remMin += mins
                                            SleepSessionRecord.STAGE_TYPE_AWAKE,
                                            SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED,
                                            SleepSessionRecord.STAGE_TYPE_OUT_OF_BED -> awakeMin += mins
                                        }
                                    }
                                }
                                val actualSleepMin = (totalSessionMin - awakeMin).coerceAtLeast(
                                    if (deepMin + lightMin + remMin > 0) deepMin + lightMin + remMin else totalSessionMin
                                )
                                if (actualSleepMin > 0L) {
                                    out.put("total_min", actualSleepMin.toInt())
                                    out.put("bed_time", timeFmt.format(firstBed))
                                    out.put("wake_time", timeFmt.format(lastWake))
                                    if (deepMin > 0L) out.put("deep_min", deepMin.toInt())
                                    if (lightMin > 0L) out.put("light_min", lightMin.toInt())
                                    if (remMin > 0L) out.put("rem_min", remMin.toInt())
                                    if (awakeMin > 0L) out.put("awake_min", awakeMin.toInt())
                                }
                            }
                        }
                    }

                    // 6. 最近 30 天最新体重 & 体脂率
                    val lookback30d = now.minus(Duration.ofDays(30))
                    if (granted.contains(HealthPermission.getReadPermission(WeightRecord::class))) {
                        val weights = client.readRecords(
                            ReadRecordsRequest(
                                recordType = WeightRecord::class,
                                timeRangeFilter = TimeRangeFilter.between(lookback30d, now)
                            )
                        ).records
                        val latestWeight = weights.maxByOrNull { it.time }
                        if (latestWeight != null) {
                            sources.add(mapSourceLabel(latestWeight.metadata.dataOrigin.packageName))
                            val kg = (latestWeight.weight.inKilograms * 10.0).roundToInt() / 10.0
                            val wDate = dateFmt.format(latestWeight.time)
                            out.put("weight_kg", kg)
                            out.put("weight_date", wDate)
                            out.put("weight_is_today", wDate == today.format(DateTimeFormatter.ISO_LOCAL_DATE))
                        }
                    }

                    if (granted.contains(HealthPermission.getReadPermission(BodyFatRecord::class))) {
                        val fats = client.readRecords(
                            ReadRecordsRequest(
                                recordType = BodyFatRecord::class,
                                timeRangeFilter = TimeRangeFilter.between(lookback30d, now)
                            )
                        ).records
                        val latestFat = fats.maxByOrNull { it.time }
                        if (latestFat != null) {
                            sources.add(mapSourceLabel(latestFat.metadata.dataOrigin.packageName))
                            val pct = (latestFat.percentage.value * 10.0).roundToInt() / 10.0
                            out.put("body_fat_pct", pct)
                            out.put("body_fat_date", dateFmt.format(latestFat.time))
                        }
                    }
                }

                // 7. 融合手机自带硬件计步 / 小米系统计步（解决国内 App 锁死 Health Connect 时无步数的问题）
                val localPair = readBestLocalDeviceSteps()
                val bestSteps = listOfNotNull(hcSteps, localPair?.first).maxOrNull()
                if (bestSteps != null && bestSteps > 0) {
                    out.put("steps", bestSteps)
                    if (localPair != null && (hcSteps == null || localPair.first >= hcSteps)) {
                        sources.add(localPair.second)
                    }
                }

                val srcArr = JSArray()
                sources.forEach { srcArr.put(it) }
                out.put("sources", srcArr)
                call.resolve(out)
            } catch (e: Exception) {
                call.reject("同步健康数据失败: ${e.message}", e)
            }
        }
    }
}
