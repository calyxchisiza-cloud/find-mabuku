import { useState } from "react";
import { Platform, View, type StyleProp, type ViewStyle } from "react-native";
import { BannerAd, BannerAdSize, TestIds } from "react-native-google-mobile-ads";
import { StartioBanner } from "@kastorcode/expo-startio";

const UNIT_ID = __DEV__ ? TestIds.BANNER : "ca-app-pub-3320377580334997/7799342117";

export function AdBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return Platform.OS === "android" ? (
      <View style={[{ alignItems: "center", marginVertical: 14 }, style]}>
        <StartioBanner />
      </View>
    ) : null;
  }

  return (
    <View style={[{ alignItems: "center", marginVertical: 14 }, style]}>
      <BannerAd
        unitId={UNIT_ID}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        onAdFailedToLoad={() => setFailed(true)}
      />
    </View>
  );
}
