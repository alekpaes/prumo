import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.prumo.balanca',
  appName: 'Prumo',
  webDir: 'dist',
  ios: {
    // A página já respeita as áreas seguras; o iOS não deve somar outra margem.
    contentInset: 'never',
    // Mesmo amarelo da tela de abertura, para não piscar branco.
    backgroundColor: '#ffc814',
    scheme: 'Prumo',
  },
  plugins: {
    LocalNotifications: { presentationOptions: ['banner', 'sound'] },
  },
};

export default config;
