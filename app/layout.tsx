import type { Metadata } from "next";
import "@fontsource-variable/cormorant-garamond";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/noto-sans-sc";
import "./site-fonts.css";
import "./globals.css";
import { SiteNav } from "@/components/SiteNav";
import { MouseGestures } from "@/components/MouseGestures";

export const metadata: Metadata = {
  title: "Rovelast | rover95",
  description: "rover95 的个人网站，收录网页实验和摄影作品。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="site-local-fonts">
        <MouseGestures />
        <div className="site-shell">
          <SiteNav />
          {children}
        </div>
      </body>
    </html>
  );
}
