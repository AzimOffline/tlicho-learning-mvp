import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "ca.tlicho.learning",
  appName: "Tłı̨chǫ Learning",
  webDir: "mobile/out",
  backgroundColor: "#f5f9fc",
  android: {
    backgroundColor: "#f7fbfe",
  },
  ios: {
    // Lay the web view out edge-to-edge; the UI pads itself with the
    // env(safe-area-inset-*) values so content clears the notch and
    // home indicator.
    contentInset: "never",
    backgroundColor: "#f5f9fc",
    scheme: "Tlicho Learning",
    limitsNavigationsToAppBoundDomains: false,
    preferredContentMode: "mobile",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      launchFadeOutDuration: 250,
      backgroundColor: "#062a4d",
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: true,
      style: "LIGHT",
    },
  },
};

export default config;
