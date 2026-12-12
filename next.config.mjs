/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Serve AVIF where the browser supports it (smaller than WebP), WebP otherwise
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "i.ibb.co" },
      { protocol: "https", hostname: "hebbkx1anhila5yf.public.blob.vercel-storage.com" },
    ],
  },
  async headers() {
    // Let browsers keep the big static media between visits
    const cache = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];
    return [
      { source: "/videos/:path*", headers: cache },
      { source: "/:file(.*\\.(?:jpg|jpeg|png|webp|svg))", headers: cache },
    ];
  },
};

export default nextConfig;
