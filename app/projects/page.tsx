import { AnimatedLanding } from "@/components/AnimatedLanding";

const projects = [
  "Immersive Portfolio Engine",
  "Realtime Visual Notes",
  "Photo Archive Index",
  "Interface Motion Lab",
];

export default function ProjectsPage() {
  return (
    <AnimatedLanding>
      <div className="noise-layer" />
      <section className="relative z-10 mx-auto min-h-screen max-w-7xl px-6 pb-20 pt-36 sm:px-10">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
          <div>
            <p className="reveal-up mb-5 text-sm font-bold tracking-[0.35em] text-[#8db6ff]">PROJECTS</p>
            <h1 className="reveal-up font-[var(--font-display)] text-6xl font-bold leading-none tracking-[-0.045em] sm:text-8xl">
              项目页面用于承载作品、实验和工程记录。
            </h1>
          </div>
          <p className="reveal-up text-lg leading-8 text-white/70">
            当前先放入项目列表骨架，后续可以替换为真实项目封面、GitHub 链接、技术说明、案例复盘和可交互 Demo。
          </p>
        </div>

        <div className="mt-14 grid gap-5 md:grid-cols-2">
          {projects.map((project, index) => (
            <article
              key={project}
              className="reveal-up rainbow-card-dark group min-h-64 overflow-hidden rounded-[2rem] p-7 text-[var(--paper)]"
            >
              <div className="flex items-center justify-between">
                <span className="bg-gradient-to-r from-[#ff73ba] via-[#ffd76a] to-[#52d8ff] bg-clip-text font-[var(--font-display)] text-5xl text-transparent">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="rainbow-glass-chip rounded-full px-4 py-2 text-xs font-bold tracking-[0.22em] text-white/84">
                  CASE
                </span>
              </div>
              <h2 className="mt-16 text-3xl font-bold">{project}</h2>
              <p className="mt-4 max-w-xl leading-7 text-white/66">
                预留项目卡片结构，支持后续扩展封面图、技术标签、详情页和外部链接。
              </p>
            </article>
          ))}
        </div>
        <div className="mt-14 grid gap-5 md:grid-cols-2">
          {projects.map((project, index) => (
            <article
              key={project}
              className="reveal-up rainbow-card-dark group min-h-64 overflow-hidden rounded-[2rem] p-7 text-[var(--paper)]"
            >
              <div className="flex items-center justify-between">
                <span className="bg-gradient-to-r from-[#52d8ff] via-[#8e7dff] to-[#ff73ba] bg-clip-text font-[var(--font-display)] text-5xl text-transparent">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="rainbow-glass-chip rounded-full px-4 py-2 text-xs font-bold tracking-[0.22em] text-white/84">
                  CASE
                </span>
              </div>
              <h2 className="mt-16 text-3xl font-bold">{project}</h2>
              <p className="mt-4 max-w-xl leading-7 text-white/66">
                预留项目卡片结构，支持后续扩展封面图、技术标签、详情页和外部链接。
              </p>
            </article>
          ))}
        </div>
        <div className="mt-14 grid gap-5 md:grid-cols-2">
          {projects.map((project, index) => (
            <article
              key={project}
              className="reveal-up rainbow-card-dark group min-h-64 overflow-hidden rounded-[2rem] p-7 text-[var(--paper)]"
            >
              <div className="flex items-center justify-between">
                <span className="bg-gradient-to-r from-[#ffd76a] via-[#ff73ba] to-[#8e7dff] bg-clip-text font-[var(--font-display)] text-5xl text-transparent">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="rainbow-glass-chip rounded-full px-4 py-2 text-xs font-bold tracking-[0.22em] text-white/84">
                  CASE
                </span>
              </div>
              <h2 className="mt-16 text-3xl font-bold">{project}</h2>
              <p className="mt-4 max-w-xl leading-7 text-white/66">
                预留项目卡片结构，支持后续扩展封面图、技术标签、详情页和外部链接。
              </p>
            </article>
          ))}
        </div>
      </section>
    </AnimatedLanding>
  );
}
