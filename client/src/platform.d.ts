export {};
declare global {
  interface Window {
    __PLATFORM_CONFIG__?: {
      supabaseUrl: string;
      supabaseAnonKey: string;
      aiEnabled: boolean;
    };
  }
}
