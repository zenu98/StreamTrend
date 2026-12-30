import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "stream-trend-roan.vercel.app" }],
        destination: "https://streamtrend.xyz/:path*",
        permanent: true, // 301 리다이렉트
      },
    ];
  },
  cacheComponents: true,
  experimental: {
    // 로딩 화면(loading.tsx)이 먼저 뜰 때도 페이지 이동 후 맨 위로 스크롤되게 함
    appNewScrollHandler: true,
  },
  cacheLife: {
    statsTime: {
      stale: 30,
      revalidate: 300,
      expire: 3600,
    },
    broadcastRank: {
      stale: 3600,
      revalidate: 86400,
      expire: 86400 * 7,
    },
    dailySummary: {
      stale: 300,
      revalidate: 86400,
      expire: 86400 * 2,
    },
  },
  images: {
    minimumCacheTTL: 86400, // 이미지 최적화 캐싱 시간 24시간

    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.chzzk.naver.com",
      },
      {
        protocol: "https",
        hostname: "**.pstatic.net",
      },
      {
        protocol: "https",
        hostname: "livecloud-thumb.akamaized.net",
      },
    ],
  },
};
export default nextConfig;
