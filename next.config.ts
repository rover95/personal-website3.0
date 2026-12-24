import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.STATIC_EXPORT === "1" ? {output: "export", images: {unoptimized:true}} : {}),
  devIndicators: false,
  // R3F/WebGL contexts are expensive to mount twice in dev; StrictMode's double
  // mount can surface as repeated "Context Lost" while iterating on the scene.
  reactStrictMode: false,
};

export default nextConfig;
