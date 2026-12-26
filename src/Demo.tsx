import { useRef, useState, useEffect } from "react";
import Cube from "cubejs";
import { axes, motion, plus, rotate, stickers, type Vec } from "./space";
import { basis, transition, frontOf, topOf } from "./scan";
import { colors, letters, names } from "./color";
import { Pause, Play, RotateCcw } from "lucide-react";

function draw(
  canvas: HTMLCanvasElement,
  state: string,
  move: string,
  t: number,
  yaw: number,
  pitch: number,
  side: number,
  roll: number,
  scan?: { from: string; to: string },
) {
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(2, 0, 0, 2, 170, 170);
  ctx.clearRect(-85, -85, 170, 170);
  const projection = scan && basis(scan.from);
  const change = scan && transition(scan.from, scan.to);
  const pose = (v: Vec) => {
    if (projection && change)
      return rotate(projection(v), change.axis, change.angle * t);
    const sideAngle = [1, -1, 0, -1, 1, 2][side];
    const facing = rotate(
      v,
      axes[side === 0 || side === 3 ? 1 : 0],
      ((sideAngle * Math.PI) / 2) *
        (roll && side !== 2 ? Math.min(1, 2 * (1 - t)) : 1 - t),
    );
    return rotate(
      facing,
      axes[2],
      ((-roll * Math.PI) / 2) * (side !== 2 ? Math.max(0, 1 - 2 * t) : 1 - t),
    );
  };
  const view = (v: Vec) =>
    rotate(rotate(pose(v), axes[0], yaw), axes[1], pitch);
  const orient = !!scan || side !== 2 || roll !== 0;
  // Expose the two dark cut surfaces while a layer is turning.
  const axis = axes[letters.indexOf(move[0])];
  const cuts = stickers
    .filter((s) => s.normal === axis)
    .flatMap((s) => [
      { ...s, center: plus(s.center, axis, -1), inside: true },
      { ...s, normal: plus([0, 0, 0], axis, -1), inside: true },
    ]);
  const tiles = [...stickers, ...cuts]
    .map(motion(move, orient ? 0 : t))
    .map(({ center, normal, right, up, active }, i) => {
      const c = view(plus(center, normal, 0.5));
      const x = view(right),
        y = view(up);
      return {
        c,
        x,
        y,
        visible: view(normal)[2] > 0.001,
        active: active && !orient,
        i,
      };
    })
    .filter((v) => v.visible)
    .sort((a, b) => a.c[2] - b.c[2]);
  for (const { c, x, y, active, i } of tiles) {
    ctx.save();
    ctx.transform(
      x[0] * 32,
      -x[1] * 32,
      y[0] * 32,
      -y[1] * 32,
      c[0] * 32,
      -c[1] * 32,
    );
    ctx.fillStyle = "#282235";
    ctx.fillRect(-0.51, -0.51, 1.02, 1.02);
    if (i >= 54) {
      ctx.restore();
      continue;
    }
    ctx.beginPath();
    ctx.roundRect(-0.46, -0.46, 0.92, 0.92, 0.1);
    ctx.fillStyle = colors[letters.indexOf(state[i])] ?? "#d2cacf";
    ctx.fill();
    if (!active && !orient) {
      ctx.fillStyle = "rgba(36,24,51,.32)";
      ctx.fill();
    }
    ctx.restore();
  }
}
function Face({ state, label }: { state: string; label: string }) {
  return (
    <div className="mini">
      <div>
        {[...state.slice(18, 27)].map((c, i) => (
          <i key={i} style={{ background: colors[letters.indexOf(c)] }} />
        ))}
      </div>
      {label}
    </div>
  );
}
export function Demo({
  state,
  move,
  side,
  roll,
}: {
  state: string;
  move: string;
  side: number;
  roll: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [playing, play] = useState(true);
  const [reset, replay] = useState(0);
  const drag = useRef<number[] | null>(null);
  const view = useRef([-0.54, 0.4]);
  const elapsed = useRef(0);
  const orient = side !== 2 || roll !== 0;
  useEffect(() => {
    elapsed.current = 0;
    view.current = [
      move[0] === "L" && !orient ? 0.56 : -0.54,
      move[0] === "D" && !orient ? -0.42 : 0.4,
    ];
  }, [reset, side, roll, move, orient]);
  useEffect(() => {
    let id = 0,
      last = performance.now();
    function render(now: number) {
      if (playing)
        elapsed.current = (elapsed.current + Math.min(80, now - last)) % 3400;
      last = now;
      const u = Math.max(0, Math.min(1, (elapsed.current - 650) / 1550));
      draw(
        canvas.current!,
        state,
        move,
        u * u * (3 - 2 * u),
        view.current[0],
        view.current[1],
        side,
        roll,
      );
      id = requestAnimationFrame(render);
    }
    id = requestAnimationFrame(render);
    return () => cancelAnimationFrame(id);
  }, [playing, state, move, side, roll]);
  const after = Cube.fromString(state).move(move).asString();
  return (
    <div className="demo">
      <div>
        <canvas
          width={340}
          height={340}
          aria-label="可拖曳的立體方塊"
          ref={canvas}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = [e.clientX, e.clientY];
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            view.current[0] += (e.clientX - drag.current[0]) * 0.018;
            view.current[1] = Math.max(
              -1.5,
              Math.min(
                1.5,
                view.current[1] + (e.clientY - drag.current[1]) * 0.018,
              ),
            );
            drag.current = [e.clientX, e.clientY];
          }}
          onLostPointerCapture={() => (drag.current = null)}
        />
        <div>拖曳看{orient ? "拿法" : "其他角度"}</div>
      </div>
      <div>
        <b>{orient ? "先轉整顆" : "只轉亮色那層"}</b>
        <div className="compare">
          <Face state={state} label="正面轉前" />→
          <Face state={after} label="轉後" />
        </div>
        <button onClick={() => play(!playing)}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
          {playing ? "暫停" : "播放"}
        </button>
        <button
          onClick={() => {
            replay(reset + 1);
            play(true);
          }}
        >
          <RotateCcw size={15} />
          重播
        </button>
      </div>
    </div>
  );
}

export function ScanGuide({
  from,
  to,
  state,
}: {
  from: string;
  to: string;
  state: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const start = performance.now();
    let id = 0;
    function render(now: number) {
      const t = Math.min(1, Math.max(0, (((now - start) % 2900) - 450) / 1250));
      draw(ref.current!, state, "F", t * t * (3 - 2 * t), -0.46, 0.41, 2, 0, {
        from,

        to,
      });
      id = requestAnimationFrame(render);
    }
    id = requestAnimationFrame(render);
    return () => cancelAnimationFrame(id);
  }, [state, from, to]);
  const front = frontOf(to),
    top = topOf(to);

  return (
    <div className="scanGuide">
      <canvas width={340} height={340} ref={ref} aria-label="整顆換面示範" />
      <div>
        <strong>
          {from === to ? "保持這個拿法" : transition(from, to).text}
        </strong>
        <div>{names[front]}色中心朝鏡頭</div>
        <div>{names[top]}色中心朝上</div>
        <small>握緊三層，一起轉動</small>
      </div>
    </div>
  );
}
