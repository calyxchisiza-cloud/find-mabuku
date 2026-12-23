// Load environment variables with proper priority (system > .env)
import "./scripts/load-env.js";
import type { ExpoConfig } from "expo/config";

const bundleId = "com.findmabuku.app";
const scheme = "findmabuku";

const publicRuntime = {
  oauthPortalUrl: process.env.MANUS_OAUTH_PORTAL_URL ?? process.env.VITE_OAUTH_PORTAL_URL ?? process.env.EXPO_PUBLIC_OAUTH_PORTAL_URL ?? "",
  oauthServerUrl: process.env.MANUS_OAUTH_API_URL ?? process.env.OAUTH_SERVER_URL ?? process.env.EXPO_PUBLIC_OAUTH_SERVER_URL ?? "",
  appId: process.env.MANUS_PROJECT_ID ?? process.env.VITE_APP_ID ?? process.env.EXPO_PUBLIC_APP_ID ?? "",
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? "",
};

const config = {
  name: "Mabuku Mobile",
  slug: "mabuku",
  version: "1.0.14",
  logoUrl: "https://findmabuku.online/brand/find-mabuku-mark.png",
  extra: { ...publicRuntime, eas: { projectId: "bff2c1a5-43bf-43ba-812e-f261121dab99" } },
  // Over-the-air updates: JavaScript and design fixes reach installed apps
  // with `eas update`, no new build. A native change (new module, permission,
  // SDK upgrade) still needs a build; bump `version` when you make one so the
  // old installs keep receiving only updates that match their native code.
  runtimeVersion: { policy: "appVersion" },
  updates: { url: "https://u.expo.dev/bff2c1a5-43bf-43ba-812e-f261121dab99", checkAutomatically: "ON_LOAD", fallbackToCacheTimeout: 0 },
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: scheme,
  userInterfaceStyle: "light",
  ios: { supportsTablet: true, bundleIdentifier: bundleId, infoPlist: { ITSAppUsesNonExemptEncryption: false } },
  android: {
    adaptiveIcon: { backgroundColor: "#23483A", foregroundImage: "./assets/images/android-icon-foreground.png", backgroundImage: "./assets/images/android-icon-background.png", monochromeImage: "./assets/images/android-icon-monochrome.png" },
    predictiveBackGestureEnabled: false,
    package: bundleId,
    versionCode: 15,
    permissions: ["POST_NOTIFICATIONS"],
    intentFilters: [{ action: "VIEW", autoVerify: true, data: [{ scheme: scheme, host: "*" }], category: ["BROWSABLE", "DEFAULT"] }],
  },
  web: { bundler: "metro", output: "static", favicon: "./assets/images/favicon.png" },
  plugins: ["./plugins/withLargeHeap", "expo-asset", "expo-router", ["expo-audio", { microphonePermission: "Allow $(PRODUCT_NAME) to access your microphone." }], ["expo-video", { supportsBackgroundPlayback: true, supportsPictureInPicture: true }], ["expo-splash-screen", { image: "./assets/images/splash-icon.png", imageWidth: 200, resizeMode: "contain", backgroundColor: "#FAF7F0", dark: { backgroundColor: "#23483A" } }], ["expo-build-properties", { android: { buildArchs: ["armeabi-v7a", "arm64-v8a"], minSdkVersion: 24 } }]],
  experiments: { typedRoutes: true, reactCompiler: true },
} as ExpoConfig & { logoUrl: string };

export default config;
