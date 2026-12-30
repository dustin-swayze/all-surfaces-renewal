/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SITE_NAME?: string;
  readonly VITE_CONTACT_EMAIL?: string;
  readonly VITE_CONTACT_PHONE?: string;
  readonly VITE_FACEBOOK_URL?: string;
  readonly VITE_SERVICE_AREA?: string;
  readonly VITE_BUSINESS_HOURS?: string;
  readonly VITE_LOGO_URL?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Set in vite.config.ts at build time. */
declare const __BUILD_YEAR__: string;
/** Set in vite.config.ts at build time: show the photo field on the quote form. */
declare const __QUOTE_PHOTOS__: boolean;
/** Owner-fact notes are shown in this build (dev server, previews). See scripts/owner-notes-mode.mjs. */
declare const __OWNER_NOTES__: boolean;
