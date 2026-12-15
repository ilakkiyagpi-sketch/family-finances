plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The signing key comes from GitHub secrets at build time; it is never stored in the repository.
val ksPath: String? = System.getenv("FF_KEYSTORE")
val ksPass: String? = System.getenv("FF_KEYSTORE_PASS")

android {
    namespace = "app.familyfinances"
    compileSdk = 34

    defaultConfig {
        applicationId = "app.familyfinances"
        minSdk = 26
        targetSdk = 34
        versionCode = (System.getenv("FF_VERSION_CODE") ?: "1").toInt()
        versionName = "1." + (System.getenv("FF_VERSION_CODE") ?: "0")
    }

    signingConfigs {
        if (ksPath != null && ksPass != null) {
            create("release") {
                storeFile = file(ksPath)
                storePassword = ksPass
                keyAlias = "family"
                keyPassword = ksPass
                storeType = "pkcs12"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
    // Sign in with Google through the phone's own account picker
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
}
