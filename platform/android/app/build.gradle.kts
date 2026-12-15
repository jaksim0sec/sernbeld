plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
// Diagnostic emulator ABI is explicitly opt-in; the default APK stays ARM64.
val smokeAbi = providers.gradleProperty("authoritySmokeAbi").orElse("arm64-v8a").get()
require(smokeAbi in setOf("arm64-v8a", "x86_64"))
android {
    namespace = "dev.sernbeld.authority"
    compileSdk = 34
    ndkVersion = "27.2.12479018"
    defaultConfig {
        applicationId = "dev.sernbeld.authority"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "0.1-authority"
        ndk { abiFilters += smokeAbi }
        testInstrumentationRunner = "dev.sernbeld.authority.PreviewSmoke"
        externalNativeBuild { cmake { arguments += listOf("-DSERNBELD_AUTHORITY_PREVIEW=ON", "-DSERNBELD_BUILD_TESTS=OFF"); targets += "sernbeld_authority_preview" } }
    }
    externalNativeBuild { cmake { path = file("../../../CMakeLists.txt"); version = "3.22.1" } }
    sourceSets.getByName("main").assets.srcDir("../../../native/shared-runtime/build/authority-content")
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
