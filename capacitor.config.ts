interface SamriddhiCapacitorConfig {
  appId: string;
  appName: string;
  webDir: string;
  server: {
    androidScheme: 'https' | 'http';
    iosScheme: 'capacitor' | 'https' | 'http';
    cleartext: boolean;
  };
  android: {
    allowMixedContent: boolean;
  };
  ios: {
    contentInset: 'always' | 'automatic' | 'never';
  };
}

const config: SamriddhiCapacitorConfig = {
  appId: 'in.samriddhitravels.app',
  appName: 'Samriddhi Travels',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
  ios: {
    contentInset: 'automatic',
  },
};

export default config;
