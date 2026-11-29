export type EnvConfig = {
  backendUrl: string;
  isDevelopment: boolean;
  clientVersion: string;
  recaptchaSiteKey: string;
  quickLoginEmail: string | undefined;
  quickLoginPassword: string | undefined;
  /** self-hosted karaoke-api; "" = same origin (when karaoke-api serves the build) */
  karaokeApiUrl: string;
};

declare module "virtual:env-config" {
  export const envConfig: EnvConfig;
}
