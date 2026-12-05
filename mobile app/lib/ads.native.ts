import { Platform } from "react-native";
import mobileAds, { MaxAdContentRating } from "react-native-google-mobile-ads";
import { initStartio } from "@kastorcode/expo-startio";

export const STARTIO_APP_ID = "211315188";

export function initAds() {
  void mobileAds()
    .setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.PG })
    .then(() => mobileAds().initialize())
    .catch(() => {
      // Ads are optional; never block the app when the SDK can't start.
    });

  if (Platform.OS === "android") {
    try {
      void initStartio(STARTIO_APP_ID, __DEV__).catch(() => {});
    } catch {
      // Missing native module must not take the app down.
    }
  }
}
