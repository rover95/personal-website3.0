import type { Metadata } from "next";
import { ProjectIndex } from "./ProjectIndex";
import styles from "./projects.module.css";

export const metadata: Metadata = { title: "作品光谱 · Rovelast", description: "调谐七个频道，浏览摄影展、独立网站、界面与画布实验。" };

export default function ProjectsPage() {
  return <main className={styles.page}><div className={styles.shell}><ProjectIndex /></div></main>;
}
