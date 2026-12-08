plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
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
        ndk { abiFilters += "arm64-v8a" }
        externalNativeBuild { cmake { arguments += "-DSERNBELD_AUTHORITY_PREVIEW=ON"; targets += "sernbeld_authority_preview" } }
    }
    externalNativeBuild { cmake { path = file("../../../CMakeLists.txt"); version = "3.22.1" } }
    sourceSets.getByName("main").assets.srcDir("../../../native/shared-runtime/build/authority-content")
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
