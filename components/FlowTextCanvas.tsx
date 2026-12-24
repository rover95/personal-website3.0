"use client";

import { useEffect, useRef } from "react";

const NATURAL_WIDTH = 1356;
const NATURAL_HEIGHT = 380;
const CIRCLES_PER_SEGMENT = 60;
const DPR_LIMIT = 1.5;
const FLOW_STROKES = [
  {
    start: { x: 1182.9, y: 144.5 },
    segments: ["1244.0,136.6,1290.6,133.8,1326.0,131.9"],
  },
  {
    start: { x: 34, y: 354.7 },
    segments: [
      "123.3,277.1,164.4,207.1,199.2,131.0",
      "204.2,114.0,195.6,109.2,182.7,110.9",
      "167.7,114.4,166.9,123.2,167.4,132.5",
      "167.9,140.6,181.2,169.8,199.0,175.3",
      "219.8,178.4,241.3,149.8,254.5,166.9",
      "264.1,176.9,204.0,306.6,247.0,311.4",
      "287.3,320.2,338.5,206.3,353.4,188.2",
      "369.4,167.9,380.7,150.1,405.3,149.5",
      "438.9,148.8,450.2,164.4,454.6,189.8",
      "457.1,219.6,453.8,313.4,394.8,313.3",
      "336.4,308.3,351.3,222.5,352.7,208.5",
      "354.8,199.8,354.2,191.1,361.5,186.2",
      "377.4,182.0,373.1,228.3,443.9,229.8",
      "486.1,232.3,499.4,159.0,525.9,158.5",
      "546.0,155.8,510.3,314.2,546.8,318.9",
      "573.3,315.5,611.7,152.2,621.9,151.1",
      "629.5,152.1,632.1,207.7,660.2,232.2",
      "680.7,248.4,744.3,244.7,753.9,222.6",
      "764.3,191.1,741.3,152.8,704.5,158.5",
      "668.6,165.8,667.6,209.3,668.5,244.3",
      "672.5,281.9,683.5,317.0,717.1,318.2",
      "746.2,318.0,768.6,304.6,790.9,274.7",
      "808.9,257.5,875.0,141.5,904.1,89.9",
      "920.2,63.5,931.0,27.4,912.1,29.6",
      "864.9,37.3,782.4,308.5,833.0,312.9",
      "873.0,323.0,909.4,254.4,923.9,231.1",
      "937.9,206.8,945.9,197.4,954.3,189.0",
      "966.5,181.0,986.0,171.5,997.2,174.9",
      "987.9,178.7,968.1,174.8,945.7,200.8",
      "916.4,239.3,883.3,308.7,937.5,312.8",
      "985.3,317.3,1014.6,190.5,1005.9,181.7",
      "1002.5,178.5,998.9,179.6,996.3,186.2",
      "991.1,194.4,973.7,318.4,1021.1,313.2",
      "1063.3,316.0,1125.7,191.3,1121.7,170.9",
      "1121.2,158.4,1107.3,162.7,1101.4,179.1",
      "1090.5,237.3,1162.6,287.4,1134.5,307.9",
      "1121.9,316.0,1105.3,313.4,1092.1,307.4",
      "1081.4,298.0,1089.4,281.0,1101.9,278.5",
      "1133.0,271.4,1144.3,285.8,1170.9,277.5",
      "1211.2,273.9,1287.2,49.2,1278.1,35.6",
      "1277.3,26.3,1261.7,25.3,1258.2,40.3",
      "1249.6,49.3,1199.8,277.3,1227.3,303.2",
      "1251.0,325.4,1290.9,310.2,1328.0,276.4",
    ],
  },
];
const POINT_COUNT = FLOW_STROKES.reduce((total, stroke) => total + stroke.segments.length, 0);

type FlowPoint = {
  countX: number;
  countY: number;
  ecx: number;
  ecy: number;
  ex: number;
  ey: number;
  invert: number;
  startsStroke: boolean;
  scx: number;
  scy: number;
  sx: number;
  sy: number;
  wiggleX: number;
  wiggleY: number;
};

const colors = [
  { r: 255, g: 0, b: 100 },
  { r: 0, g: 105, b: 200 },
  { r: 0, g: 255, b: 120 },
  { r: 255, g: 255, b: 0 },
];

function cubicN(t: number, a: number, b: number, c: number, d: number) {
  const t2 = t * t;
  const t3 = t2 * t;

  return (
    a +
    (-a * 3 + t * (3 * a - a * t)) * t +
    (3 * b + t * (-6 * b + b * 3 * t)) * t +
    (c * 3 - c * 3 * t) * t2 +
    d * t3
  );
}

function wiggleLooper(value: number) {
  return Math.cos(value / 300) * 1.15;
}

function createPoints(scale: number, xAdjust: number): FlowPoint[] {
  return FLOW_STROKES.flatMap((stroke) =>
    stroke.segments.map((segment, index) => {
      const pointControllers = segment.split(",").map(Number);
      const previousControllers = index === 0 ? null : stroke.segments[index - 1].split(",").map(Number);

      return {
        scx: pointControllers[0] * scale + xAdjust,
        scy: pointControllers[1] * scale,
        ecx: pointControllers[2] * scale + xAdjust,
        ecy: pointControllers[3] * scale,
        ex: pointControllers[4] * scale + xAdjust,
        ey: pointControllers[5] * scale,
        countX: Math.round(Math.random() * 100),
        countY: Math.round(Math.random() * 100),
        invert: Math.random() > 0.5 ? 1 : -1,
        startsStroke: index === 0,
        sx: index === 0 ? stroke.start.x * scale + xAdjust : previousControllers![4] * scale + xAdjust,
        sy: index === 0 ? stroke.start.y * scale : previousControllers![5] * scale,
        wiggleX: 0,
        wiggleY: 0,
      };
    }),
  );
}

export function FlowTextCanvas({
  backgroundColor = "transparent",
  className = "",
  colorFlowSpeed = 3,
}: {
  backgroundColor?: string;
  className?: string;
  colorFlowSpeed?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    const context = canvas?.getContext("2d");

    if (!canvas || !parent || !context) return;

    let animationFrame = 0;
    let lastTime = 0;
    let colorOffset = Math.floor(Math.random() * CIRCLES_PER_SEGMENT);
    let height = 0;
    let heightAdjust = 0;
    let points: FlowPoint[] = [];
    let scale = 1;
    let width = 0;
    const flowSpeed = Math.max(1, colorFlowSpeed);
    const segment = Math.floor((CIRCLES_PER_SEGMENT * POINT_COUNT) / colors.length) / 2;
    const colorCycleLength = segment * colors.length;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionPreference.matches;

    const palette = Array.from({ length: colorCycleLength }, (_, phase) => {
      const colorIndex = Math.floor(phase / segment) % colors.length;
      const colorProgress = phase % segment;
      const current = colors[colorIndex];
      const next = colors[(colorIndex + 1) % colors.length];
      const t = Math.min(1, colorProgress / segment);

      const r = current.r + (next.r - current.r) * t;
      const g = current.g + (next.g - current.g) * t;
      const b = current.b + (next.b - current.b) * t;

      return `rgb(${r | 0},${g | 0},${b | 0})`;
    });

    const resize = () => {
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, DPR_LIMIT);

      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      // Keep the real ink (including its brush radius) off the viewport edges.
      const sideGutter = Math.min(120, Math.max(23, width * 0.083));
      const availableWidth = Math.max(1, width - sideGutter * 2);
      scale = Math.min(availableWidth / NATURAL_WIDTH, (height * 0.61) / NATURAL_HEIGHT);
      heightAdjust = height / 2 - (NATURAL_HEIGHT * scale) / 2;

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);

      const xAdjust = (width - NATURAL_WIDTH * scale) / 2;
      points = createPoints(scale, xAdjust);
    };

    const draw = (time: number) => {
      const interval = lastTime ? Math.min(42, Math.max(0, time - lastTime)) : 0;
      lastTime = time;
      context.clearRect(0, 0, width, height);
      if (backgroundColor !== "transparent") {
        context.fillStyle = backgroundColor;
        context.fillRect(0, 0, width, height);
      }
      context.globalAlpha = 1;
      context.globalCompositeOperation = "source-over";

      let previousWiggleX = 0;
      let previousWiggleY = 0;
      let circleIndex = 0;
      const radius = Math.max(3, 16 * scale);

      for (let index = 0; index < POINT_COUNT; index += 1) {
        const point = points[index];
        point.wiggleX = reducedMotion ? 0 : wiggleLooper(point.countX);
        point.wiggleY = reducedMotion ? 0 : wiggleLooper(point.countY);

        if (point.startsStroke) {
          previousWiggleX = point.wiggleX;
          previousWiggleY = point.wiggleY;
        }

        for (let step = 0; step < CIRCLES_PER_SEGMENT; step += 1) {
          const t = step / (CIRCLES_PER_SEGMENT - 1);

          context.beginPath();
          context.arc(
            cubicN(t, point.sx + previousWiggleX, point.scx - point.wiggleX, point.ecx + point.wiggleX, point.ex + point.wiggleX),
            cubicN(
              t,
              point.sy + previousWiggleY + heightAdjust,
              point.scy + point.wiggleY + heightAdjust,
              point.ecy - point.wiggleY + heightAdjust,
              point.ey + point.wiggleY + heightAdjust,
            ),
            radius,
            0,
            Math.PI * 2,
          );
          context.fillStyle = palette[(circleIndex + Math.floor(colorOffset)) % colorCycleLength];
          context.fill();
          circleIndex += 1;
        }

        previousWiggleX = point.wiggleX;
        previousWiggleY = point.wiggleY;
        if (!reducedMotion) {
          point.countX += Math.random() * 6 * interval * point.invert;
          point.countY += Math.random() * 6 * interval * point.invert;
        }
      }

      if (!reducedMotion && !document.hidden) {
        colorOffset = (colorOffset - flowSpeed * interval / (1000 / 60) + colorCycleLength) % colorCycleLength;
        animationFrame = window.requestAnimationFrame(draw);
      }
    };

    const restart = () => {
      window.cancelAnimationFrame(animationFrame);
      lastTime = 0;
      if (!document.hidden) draw(performance.now());
    };
    const observeResize = () => {
      resize();
      restart();
    };
    const onMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      restart();
    };
    const observer = new ResizeObserver(observeResize);

    observeResize();
    observer.observe(parent);
    document.addEventListener("visibilitychange", restart);
    motionPreference.addEventListener("change", onMotionChange);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", restart);
      motionPreference.removeEventListener("change", onMotionChange);
      window.cancelAnimationFrame(animationFrame);
    };
  }, [backgroundColor, colorFlowSpeed]);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
