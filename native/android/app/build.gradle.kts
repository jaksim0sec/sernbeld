plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace = "dev.sernbeld.research"
    compileSdk = 34
    defaultConfig { applicationId = "dev.sernbeld.research"; minSdk = 26; targetSdk = 34; versionCode = 1; versionName = "0.1-T1" }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    testOptions { unitTests.all { it.systemProperty("referenceCsv", rootProject.file("build/reference.csv").absolutePath) } }
}
dependencies { testImplementation("junit:junit:4.13.2") }
