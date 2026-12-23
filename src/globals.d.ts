// Set at build time in vite.config.ts.
declare const __APP_COMMIT__: string;
declare const __BUILD_DATE__: string;
declare const __APP_VERSION__: string;

// The app's texts in one language, written by the build (vite.config.ts) from src/lib/i18n/messages/.
declare module "virtual:app/texts-*" {
  const texts: import("./lib/i18n/messages/all").Texts;
  export default texts;
}
