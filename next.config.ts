import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // libheif ships a large WebAssembly bundle; load it from node_modules as-is.
  serverExternalPackages: ["heic-decode", "libheif-js"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com"
      },
      {
        protocol: "https",
        hostname: "plus.unsplash.com"
      },
      {
        protocol: "https",
        hostname: "images.pexels.com"
      },
      {
        protocol: "https",
        hostname: "zjlfckqzfjdhxvwqxgyu.supabase.co"
      },
      {
        protocol: "https",
        hostname: "i.ytimg.com"
      },
      {
        protocol: "https",
        hostname: "img.youtube.com"
      }
    ]
  },

  poweredByHeader: false,

  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.vk-one.fr" }],
        destination: "https://vk-one.fr/:path*",
        permanent: true
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "vk-ochre-phi.vercel.app" }],
        destination: "https://vk-one.fr/:path*",
        permanent: true
      }
    ];
  },

  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8"
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate"
          },
          {
            key: "Service-Worker-Allowed",
            value: "/"
          }
        ]
      }
    ];
  }
};

export default nextConfig;
