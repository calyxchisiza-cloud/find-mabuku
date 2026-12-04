const { withAndroidManifest } = require("expo/config-plugins");

// PDF.js renders page canvases natively, outside the JS heap. Raising the app's
// memory ceiling keeps Android from killing the process on large textbooks.
module.exports = function withLargeHeap(config) {
  return withAndroidManifest(config, (config) => {
    const application = config.modResults.manifest.application?.[0];
    if (application) application.$["android:largeHeap"] = "true";
    return config;
  });
};
