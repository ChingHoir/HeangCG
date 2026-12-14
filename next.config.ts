import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The PDF importer reads fonts with fontkit; keep these as plain Node
  // dependencies instead of bundling them.
  serverExternalPackages: ["fontkit", "pdf-lib"],
  experimental: {
    serverActions: {
      // PDF uploads and large imports go through Server Actions.
      // (Vercel functions accept request bodies up to 4.5 MB.)
      bodySizeLimit: "8mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
