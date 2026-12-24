import type { Metadata } from "next";
import { Darkroom } from "./darkroom";

export const metadata: Metadata = {
  title: "Rover 的暗房",
  description: "Rover，一名前端开发者，也拍照片。三帧摄影与个人简介。",
};

export default function AboutPage() {
  return <Darkroom />;
}
