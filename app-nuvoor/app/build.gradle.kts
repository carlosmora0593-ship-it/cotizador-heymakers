plugins {
    id("com.android.application")
}

android {
    namespace = "mx.nuvoor.app"
    compileSdk = 37
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "mx.nuvoor.app"
        minSdk = 23
        targetSdk = 37
        versionCode = 15
        versionName = "0.2.1"
    }

    // El APK de prueba se firma con la llave de depuración de la computadora de Carlos cuando
    // GitHub la tiene como secreto (NUVOOR_DEBUG_KEYSTORE). Así se instala encima del 0.1.12
    // sin desinstalar. Sin el secreto, usa la llave de depuración de la máquina que compila.
    signingConfigs {
        getByName("debug") {
            System.getenv("NUVOOR_DEBUG_KEYSTORE_PATH")?.takeIf { it.isNotBlank() }?.let { storeFile = file(it) }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.google.zxing:core:3.5.3")
}
