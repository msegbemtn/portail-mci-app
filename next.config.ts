import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Les bibliothèques serveur lourdes ne sont pas empaquetées par Next.
  serverExternalPackages: ["pg", "pg-boss", "@node-rs/argon2", "exceljs", "docx", "nodemailer"],
  poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: "12mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
