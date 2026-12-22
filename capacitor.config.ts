// Capacitor configuration template for future Android APK / iOS IPA packaging.
// To wrap later: npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
// No rewrite of React app code is required — all platform calls go through src/platform/adapter.ts.

const config = {
  appId: 'app.togethergarden.couple',
  appName: 'Together Garden',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#fff8f2',
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
