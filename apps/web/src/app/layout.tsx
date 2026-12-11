import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";

import { SiteFooter } from "@/components/site-footer/site-footer";
import { SiteHeader } from "@/components/site-header/site-header";
import { colorSchemeScript } from "@/lib/color-scheme";
import { siteDescription, siteName, siteUrl, shareMetadata } from "@/lib/site";
import { tokensCss } from "@/lib/tokens";

import "./globals.css";

// `next/font` downloads these at build time and serves them from this origin, so the
// no-outbound-requests policy still holds (`docs/adr/0005-no-outbound-requests.md`).
const geistSans = Geist({ display: "swap", subsets: ["latin"], variable: "--font-geist-sans" });
const geistMono = Geist_Mono({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteName,
    template: `%s | ${siteName}`,
  },
  description: siteDescription,
  ...shareMetadata(siteName, siteDescription),
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    /*
     * `suppressHydrationWarning` silences the one attribute mismatch the scheme
     * script writes before hydration (`apps/web/docs/design/colour.md`).
     */
    <html
      className={`${geistSans.variable} ${geistMono.variable}`}
      lang="zh-CN"
      suppressHydrationWarning
    >
      <head>
        {/*
         * The colour scheme is decided before the first paint, and by exactly one
         * mechanism: this script reads the stored preference (or, with none, the
         * operating system's — the only thing readable before a paint) and writes one
         * attribute, which the stylesheet's `dark` variant and this site's tokens are
         * both defined against (`apps/web/docs/design/colour.md`); the policy itself is
         * `apps/web/src/lib/color-scheme.ts`.
         */}
        <script dangerouslySetInnerHTML={{ __html: colorSchemeScript() }} />
        {/*
         * The site's values, published server-side from the single source in
         * `apps/web/src/lib/tokens.ts` so the properties are in the document before
         * anything paints (`apps/web/docs/design/colour.md`).
         */}
        <style dangerouslySetInnerHTML={{ __html: tokensCss() }} />
      </head>
      <body>
        {/*
         * `data-slot` is an anchor, not a style and not behaviour: it names the region
         * so `apps/web/scripts/ui-fingerprint.mjs` can address this page by an attribute
         * of ours rather than by the component layer's classes
         * (`apps/web/docs/design/components.md`).
         */}
        <div className="flex min-h-[100dvh] flex-col" data-slot="page-shell">
          <SiteHeader />
          <main className="flex-1" data-slot="site-main">
            {children}
          </main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
