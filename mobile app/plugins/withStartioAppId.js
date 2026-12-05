const { withAndroidManifest } = require("expo/config-plugins");

// Start.io initialises through StartAppInitProvider at process start and kills
// the app when the App ID meta-data is missing (it crashed 1.0.3 on launch).
module.exports = function withStartioAppId(config, { androidAppId } = {}) {
  if (!androidAppId) throw new Error("withStartioAppId: androidAppId is required");
  return withAndroidManifest(config, (config) => {
    const application = config.modResults.manifest.application?.[0];
    if (!application) return config;
    const entries = (application["meta-data"] ?? []).filter(
      (entry) => entry.$?.["android:name"] !== "com.startapp.sdk.APPLICATION_ID",
    );
    entries.push({
      $: { "android:name": "com.startapp.sdk.APPLICATION_ID", "android:value": androidAppId },
    });
    application["meta-data"] = entries;
    return config;
  });
};
