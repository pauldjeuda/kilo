import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'cm.kilo.app', appName: 'Kilo', webDir: 'dist',
  // iPhone : seulement le module de Google, sans celui de Facebook inclus d'office
  experimental: { ios: { spm: { swiftToolsVersion: '6.1', packageTraits: { '@capacitor-firebase/authentication': ['Google'] } } } },
  android: { backgroundColor: '#FFFFFF', zoomEnabled: true }, ios: { backgroundColor: '#FFFFFF', zoomEnabled: true },
  plugins: {
    // icônes du téléphone en noir sur fond blanc, même si le téléphone est en mode sombre
    SystemBars: { style: 'LIGHT', initialViewportFitCover: true },
    SplashScreen: { launchAutoHide: false, backgroundColor: '#141416' },
    FirebaseAuthentication: { providers: ['google.com'], skipNativeAuth: false },
    CapacitorSQLite: { androidIsEncryption: true, iosIsEncryption: true, iosKeychainPrefix: 'cm.kilo.app', iosDatabaseLocation: 'Library/CapacitorDatabase' },
  },
};
export default config;
