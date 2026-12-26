import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Camera, ShieldCheck, RotateCcw, Timer, X } from "lucide-react";
import {
  path,
  frontOf,
  topOf,
  canonical,
  linkedPose,
  direction,
  alignGrid,
} from "./scan";
import { ScanGuide, Demo } from "./Demo";
import { Buddy, Arrow } from "./visual";
import { names, colors, letters, tops, classify, type RGB } from "./color";
import { tracker, type Joint } from "./vision";
import { orientations, suspects, watchMove, validate, type plan } from "./cube";
import "./style.css";
type Page = "home" | "scan" | "edit" | "busy" | "teach" | "done" | "error";
const empty = (): (RGB[] | null)[] => Array(6).fill(null);
function instruction(move: string) {
  const rev = move.includes("'");
  const dir = [
    "上面那層往" + (rev ? "右" : "左"),
    "右邊那層往" + (rev ? "下" : "上"),
    "正面那層" + (rev ? "逆" : "順") + "時針",
    "下面那層往" + (rev ? "左" : "右"),
    "左邊那層往" + (rev ? "上" : "下"),
    "背面那層從正面看" + (rev ? "順" : "逆") + "時針",
  ][letters.indexOf(move[0])];
  return "把" + dir + "轉" + (move.endsWith("2") ? "半圈" : "四分之一圈");
}
function App() {
  const [page, set] = useState<Page>("home"),
    [error, warn] = useState(""),
    [face, select] = useState(0),
    [cell, pick] = useState(-1);
  const [faces, save] = useState(empty),
    [fix, paint] = useState<Record<number, number>>({});
  const [steps, route] = useState<ReturnType<typeof plan>>([]),
    [step, go] = useState(0),
    [time, tick] = useState(0);
  const video = useRef<HTMLVideoElement>(null),
    worker = useRef<Worker | null>(null);
  const [ready, enable] = useState(false);
  const count = faces.filter(Boolean).length;
  const board = faces.map((s, i) =>
    s
      ? classify(s, i, faces).map((c, j) => fix[i * 9 + j] ?? c)
      : Array.from({ length: 9 }, (_, j) => (j === 4 ? i : -1)),
  );
  const current = steps[step];
  const active = ["scan", "edit", "busy", "teach"].includes(page);
  function stop() {
    const v = video.current;
    if (v) {
      (v.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
      v.srcObject = null;
    }
    worker.current?.terminate();
    enable(false);
  }
  function leave(p: Page) {
    stop();
    set(p);
  }
  async function start() {
    advance(0);
    locked.current.clear();
    flag([]);
    rescan(false);
    suggest("");
    save(empty());
    paint({});
    select(0);
    warn("");
    pick(-1);
    tick(0);
    go(0);
    set("scan");
    try {
      if (!window.isSecureContext) throw new Error("secure");
      if (!navigator.mediaDevices?.getUserMedia) throw new Error();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      const v = video.current;
      if (!v) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      v.srcObject = stream;
      stream.getVideoTracks()[0].onended = () => {
        warn("相機中斷了，請重新開啟。");
        leave("error");
      };
      await v.play();
      enable(true);
    } catch (e) {
      warn(
        e instanceof Error && e.message === "secure"
          ? "請用 HTTPS 安全網址或 localhost 開啟，再試一次。"
          : e instanceof Error &&
              ["NotAllowedError", "SecurityError"].includes(e.name)
            ? "請在瀏覽器的網站權限中允許使用相機，再試一次。"
            : "找不到可用的相機，請確認裝置已連接，並關閉其他使用相機的程式。",
      );
      leave("error");
    }
  }
  const [scan, status] = useState({ progress: 0, tip: "" });
  const [pending, markPending] = useState(false);
  const [pose, track] = useState("");
  const [feedback, report] = useState("");
  const [guide, setGuide] = useState({ side: 2, roll: 0, arrow: false });
  const [manual, preview] = useState(false);
  const needsPose = guide.side !== 2 || guide.roll !== 0;
  const orient = needsPose && !manual;
  const [aligned, align] = useState(false);
  const [secondary, frameTwo] = useState("");
  const locked = useRef(new Set<number>());
  const [uncertain, flag] = useState<number[]>([]);
  const [cursor, advance] = useState(0);
  const [single, rescan] = useState(false);

  const target = single ? letters[face] + letters[tops[face]] : path[cursor];
  const previousPose = single || cursor === 0 ? target : path[cursor - 1];
  const state = board
    .flat()
    .map((c, i) =>
      c < 0 ? (i % 9 === 4 ? letters[Math.floor(i / 9)] : "?") : letters[c],
    )
    .join("");
  const [suggestion, suggest] = useState("");

  useEffect(() => {
    track("");
    preview(false);
    report("");
    setGuide({ side: 2, roll: 0, arrow: false });
    align(false);
    frameTwo("");
    if ((page !== "scan" && page !== "teach") || !ready) return;
    const locate = tracker();
    const prevId =
      page === "scan" && !single && cursor > 0 ? frontOf(previousPose) : -1;
    let link: Joint | undefined,
      linkedAt = 0;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const check =
      page === "teach" ? watchMove(current.before, current.move) : null;
    let baseline: RGB[] | undefined,
      begin = 0,
      last = -1,
      previous = 0,
      frames = 0,
      prior = -1,
      lost = 0,
      origin: number[] = [];
    const search = "讓整個方塊入鏡，正面朝向鏡頭";
    status({ progress: 0, tip: search });
    const id = setInterval(() => {
      const v = video.current,
        now = performance.now();
      if (!v || document.hidden || v.readyState < 2 || v.currentTime === last) {
        baseline = undefined;
        return;
      }
      last = v.currentTime;
      const width = v.clientWidth,
        height = v.clientHeight;
      if (!width || !height) return;
      const scale = Math.min(v.videoWidth / width, v.videoHeight / height);
      const factor = 460 / Math.max(width, height),
        w = Math.round(width * factor),
        h = Math.round(height * factor);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.drawImage(
        v,
        (v.videoWidth - width * scale) / 2,
        (v.videoHeight - height * scale) / 2,
        width * scale,
        height * scale,
        0,
        0,
        w,
        h,
      );
      const result = locate(
        ctx.getImageData(0, 0, w, h).data,
        w,
        h,
        width,
        height,
        prevId,
      );
      if (link && now - linkedAt > 1800) link = undefined;
      if (!result) {
        baseline = undefined;
        if (++lost > 2) {
          track("");
          align(false);
          frameTwo("");
          prior = -1;
          report("請讓綠面完整入鏡");
          status({ progress: 0, tip: search });
        }
        return;
      }
      lost = 0;
      const { raw, seen, transform, model } = result;
      track(transform);
      markPending(seen < 0);
      frameTwo(result.joint?.second ?? "");
      if (result.joint) {
        const j = result.joint;
        baseline = undefined;
        align(false);
        const nextFace = frontOf(target);
        if (j.incoming !== nextFace) {
          link = undefined;
          status({
            progress: 0,
            tip:
              "看到" +
              names[j.incoming] +
              "面了，請轉回" +
              names[prevId] +
              "面，再翻到" +
              names[nextFace] +
              "面",
          });
          return;
        }
        const reversed =
          link && link.dir === j.dir && link.fraction > j.fraction + 0.035;
        link = reversed ? undefined : j;
        linkedAt = now;
        status({
          progress: 0,
          tip: reversed
            ? "正在轉回上一面"
            : "已追蹤" +
              names[prevId] +
              "、" +
              names[nextFace] +
              "兩面，繼續" +
              direction[j.dir] +
              "翻",
        });
        return;
      }
      if (seen < 0) {
        baseline = undefined;
        prior = -1;
        align(false);
        frameTwo("");
        const tip = "找到外框了，請稍微轉正、避開反光";
        status({ progress: 0, tip });
        report(tip);
        return;
      }
      if (prior !== seen) baseline = undefined;
      prior = seen;
      align(seen === frontOf(target));
      if (!check && seen !== frontOf(target)) {
        if (seen !== prevId || now - linkedAt > 250) link = undefined;
        baseline = undefined;
        status({
          progress: 0,
          tip:
            "現在是" +
            names[seen] +
            "面，請換到" +
            names[frontOf(target)] +
            "面，" +
            names[topOf(target)] +
            "色朝上",
        });
        return;
      }
      const anchor = baseline;
      if (
        !anchor ||
        now - previous > 400 ||
        Math.hypot(model[2] - origin[2], model[5] - origin[5]) >
          Math.hypot(model[0], model[3]) * 0.12 ||
        raw.some((rgb, i) =>
          rgb.some((v, c) => Math.abs(anchor[i][c] - v) > 35),
        )
      ) {
        baseline = raw;
        origin = model;
        begin = now;
        frames = 0;
        if (check) {
          report("正在比對顏色…");
          setGuide((prev) => ({ ...prev, arrow: false }));
        }
      }
      previous = now;
      frames++;
      if (check) {
        if (frames >= 3) {
          const g = check(
            classify(raw, seen, faces)
              .map((c) => letters[c])
              .join(""),
            seen,
          );
          report(g.tip);
          setGuide((prev) =>
            prev.side === g.side &&
            prev.roll === g.roll &&
            prev.arrow === g.arrow
              ? prev
              : g,
          );
        }
        return;
      }
      if (!check && Math.abs(result.angle) > 0.54) {
        baseline = undefined;
        status({ progress: 0, tip: "稍微擺正，讓方塊的上緣接近水平" });
        return;
      }
      const progress = Math.min(
        1,
        (now - begin) / (link ? 250 : 390),
        frames / 5,
      );
      status({
        progress,
        tip: link
          ? "已追蹤換面，拿穩一下"
          : "找到" +
            names[seen] +
            "面，確認" +
            names[topOf(target)] +
            "色在上方",
      });
      if (progress < 1) return;
      clearInterval(id);
      const next = faces.slice();
      let incoming = canonical(raw, target);
      if (link) {
        const outgoingPose = linkedPose(prevId, seen, link.dir);
        const incomingPose = linkedPose(seen, prevId, (link.dir + 2) % 4);
        const priorSamples = faces[prevId]!;
        const oldAligned = alignGrid(
          priorSamples,
          board[prevId],
          canonical(link.oldGrid, outgoingPose),
        );
        const newAligned = alignGrid(
          raw,
          classify(raw, seen, faces),
          canonical(link.newGrid, incomingPose),
        );
        if (oldAligned && !locked.current.has(prevId)) {
          next[prevId] = oldAligned;
          locked.current.add(prevId);
        }
        if (newAligned) {
          incoming = newAligned;
          locked.current.add(seen);
        }
      }
      if (single) locked.current.add(seen);
      next[seen] = incoming;
      save(next);
      paint(
        Object.fromEntries(
          Object.entries(fix).filter(([k]) => Math.floor(+k / 9) !== seen),
        ),
      );
      warn("");
      suggest("");
      pick(-1);
      if (single || cursor === 5) {
        flag([]);
        rescan(false);
        select(seen);
        set("edit");
      } else {
        advance(cursor + 1);
        select(frontOf(path[cursor + 1]));
      }
    }, 33);
    return () => clearInterval(id);
  }, [ready, page, face, faces, fix, current, cursor, single]);
  function proceed() {
    pick(-1);
    warn("");
    const issue = validate(state);
    const options = orientations(state, locked.current);
    if (options.length > 1) {
      const different = names
        .map((_, i) => i)
        .filter(
          (i) =>
            options[0].slice(9 * i, 9 * i + 9) !==
            options[1].slice(9 * i, 9 * i + 9),
        );
      const focus = different[0];
      flag([focus]);
      select(focus);
      warn(names[focus] + "面有兩種可能方向，請只重掃這一面。");
      return;
    }
    if (issue) {
      const alternatives = options.length ? options : orientations(state);
      if (alternatives.length === 1) {
        suggest(alternatives[0]);
        const changed = names
          .map((_, i) => i)
          .filter(
            (i) =>
              state.slice(9 * i, 9 * i + 9) !==
              alternatives[0].slice(9 * i, 9 * i + 9),
          );
        select(changed[0]);
        flag(changed);
        warn(
          changed.map((i) => names[i]).join("、") +
            "面方向可能偏了，請核對上緣後套用建議或單面重掃。",
        );
      } else {
        const focus = suspects(state);
        if (focus.length) select(focus[0]);
        flag(focus);
        warn(
          issue +
            (focus.length
              ? "。請檢查" + focus.map((i) => names[i] + "面").join("、")
              : ""),
        );
      }
      return;
    }
    solve(state);
  }
  function solve(state: string) {
    if (validate(state)) {
      warn("盤面不符，請重新核對");
      set("edit");
      return;
    }
    set("busy");
    const w = (worker.current = new Worker(
      new URL("./solver.ts", import.meta.url),
      { type: "module" },
    ));
    const fail = () => {
      w.terminate();
      warn("這次沒算出來，請重新確認顏色。");
      set("edit");
    };
    w.onerror = fail;
    w.onmessage = ({ data }) => {
      w.terminate();
      if (!data) return fail();
      route(data);
      if (data.length) set("teach");
      else leave("done");
    };
    w.postMessage(state);
  }
  useEffect(() => {
    if (page !== "teach") return;
    const begin = Date.now();
    const id = setInterval(
      () => tick(Math.floor((Date.now() - begin) / 1000)),
      500,
    );
    return () => clearInterval(id);
  }, [page]);
  const title =
    page === "scan"
      ? names[frontOf(target)] + "色中心朝鏡頭"
      : page === "teach"
        ? "綠色中心朝鏡頭"
        : page === "busy"
          ? "正在找解法…"
          : "確認" + names[face] + "面顏色";
  const hint =
    page === "scan"
      ? names[topOf(target)] +
        "色中心朝上 · " +
        (single ? "單面重掃" : "掃描 " + (cursor + 1) + "/6")
      : page === "busy"
        ? "先把綠面朝鏡頭，白面朝上"
        : page === "teach"
          ? "白色中心朝上，保持這個方向"
          : names[tops[face]] + "色中心朝上，整顆換方向";
  const tiles = (i: number) =>
    board[i].map((c, j) => <i key={j} style={{ background: colors[c] }} />);
  if (!active)
    return (
      <main className="landing">
        <section>
          <Buddy />
          {page === "home" ? (
            <>
              <h1>用相機學解魔術方塊</h1>
              <p>只掃一輪，跟著立體動畫一步步還原。</p>
              <button className="primary" onClick={start}>
                <Camera size={25} strokeWidth={2.4} />
                打開相機，免費學解方塊
              </button>
              <small>
                <ShieldCheck size={17} />
                所有影像處理都在瀏覽器本機完成，不上傳、不錄影。
              </small>
            </>
          ) : (
            <>
              <h1>{page === "error" ? "相機還沒準備好" : "成功還原！"}</h1>
              <p>
                {page === "error"
                  ? error
                  : "共 " + steps.length + " 步，花了 " + time + " 秒。"}
              </p>
              <button className="primary" onClick={start}>
                {page === "error" ? "再試一次" : "重新掃描"}
              </button>
              <button onClick={() => set("home")}>回首頁</button>
            </>
          )}
        </section>
      </main>
    );
  return (
    <main className={page === "teach" ? "studio lesson" : "studio"}>
      <div className="view">
        <video muted playsInline ref={video} />
        <div className="coach">
          <Buddy />
          <div>
            <b>{title}</b>
            <div>{hint}</div>
          </div>
        </div>
        <button
          className="close"
          aria-label="回首頁"
          onClick={() => leave("home")}
        >
          <X />
        </button>
        {page === "scan" && secondary && (
          <div
            className="frame tracked incoming"
            style={{ transform: secondary }}
          />
        )}
        {(page === "edit" ||
          (pose && (page === "scan" || page === "teach"))) && (
          <div
            className={
              page === "edit"
                ? "frame edit"
                : pending
                  ? "frame tracked pending"
                  : "frame tracked"
            }
            style={page === "edit" ? undefined : { transform: pose }}
          >
            {page === "edit"
              ? board[face].map((c, j) => (
                  <button
                    key={j}
                    disabled={j === 4}
                    aria-label={"第" + (j + 1) + "格" + names[c]}
                    className={cell === j ? "chosen" : ""}
                    style={{ background: colors[c] }}
                    onClick={() => pick(j)}
                  />
                ))
              : Array.from({ length: 9 }, (_, j) => <i key={j} />)}
            {page === "teach" && guide.arrow && !pending && (
              <Arrow move={current.move} />
            )}
          </div>
        )}
      </div>
      <aside>
        {page === "teach" ? (
          <>
            <div className="row">
              <b>
                <Timer size={19} /> {time} 秒
              </b>
              <span>
                第 {step + 1} 步／共 {steps.length} 步
              </span>
            </div>
            <article>
              <progress max={steps.length} value={step + 1} />
              <strong>{current.stage}</strong>
              <h2>
                {orient ? (
                  "先調整拿法，別轉單層"
                ) : (
                  <>
                    {instruction(current.move)} <em>{current.move}</em>
                  </>
                )}
              </h2>
              <Demo
                key={step}
                state={current.before}
                move={current.move}
                side={orient ? guide.side : 2}
                roll={orient ? guide.roll : 0}
              />
              <strong role="status">
                {manual && needsPose
                  ? "請先對齊綠面朝鏡頭、白面朝上，再轉這一步"
                  : feedback || "先對照轉前圖，綠面朝鏡頭、白面朝上"}
              </strong>
            </article>
            <button
              className="primary"
              onClick={() =>
                orient
                  ? preview(true)
                  : step + 1 === steps.length
                    ? leave("done")
                    : go(step + 1)
              }
            >
              {orient
                ? "查看這一步的轉法"
                : step + 1 === steps.length
                  ? "完成最後一步"
                  : "完成，下一步"}
            </button>
            <div className="row">
              <button disabled={!step} onClick={() => go(step - 1)}>
                上一步
              </button>
              <button
                onClick={() => {
                  stop();
                  start();
                }}
              >
                <RotateCcw size={17} />
                重新掃描
              </button>
            </div>
          </>
        ) : page === "busy" ? (
          <h2>正在計算，請稍候…</h2>
        ) : (
          <>
            {page === "edit" && (
              <>
                <div className="row">
                  <b>
                    {names[face]}面 · {names[tops[face]]}色朝上
                  </b>
                  <button
                    onClick={() => {
                      const copy = faces.slice();
                      const order = [6, 3, 0, 7, 4, 1, 8, 5, 2];
                      copy[face] = order.map((j) => faces[face]![j]);
                      const corrected = { ...fix };
                      order.forEach((j, i) => {
                        const key = face * 9 + i,
                          prev = face * 9 + j;
                        if (prev in fix) corrected[key] = fix[prev];
                        else delete corrected[key];
                      });
                      locked.current.add(face);
                      flag([]);
                      paint(corrected);
                      save(copy);
                      pick(-1);
                      warn("");
                      suggest("");
                    }}
                  >
                    旋轉此面 ↻
                  </button>
                </div>
                <b>
                  {cell < 0 ? "點上方色格，就能修改顏色" : "選擇這一格的顏色"}
                </b>
                <div className="palette">
                  {colors.map((c, i) => (
                    <button
                      key={c}
                      disabled={cell < 0}
                      style={{ background: c }}
                      aria-label={names[i] + "色"}
                      onClick={() => {
                        suggest("");
                        flag([]);
                        paint({ ...fix, [face * 9 + cell]: i });
                        pick(-1);
                        warn("");
                      }}
                    />
                  ))}
                </div>
              </>
            )}
            {error && <div role="alert">{error}</div>}
            {page === "edit" && suggestion && (
              <button
                onClick={() => {
                  const reordered = faces.slice(),
                    adjustments = { ...fix };
                  for (let i = 0; i < 6; i++) {
                    const offset = i * 9;
                    const expected = suggestion.slice(offset, offset + 9);
                    let order = [0, 1, 2, 3, 4, 5, 6, 7, 8];
                    for (let j = 0; j < 4; j++) {
                      if (
                        order.map((k) => state[offset + k]).join("") ===
                        expected
                      )
                        break;
                      order = [6, 3, 0, 7, 4, 1, 8, 5, 2].map((k) => order[k]);
                    }
                    reordered[i] = order.map((k) => faces[i]![k]);
                    order.forEach((k, j) => {
                      if (offset + k in fix)
                        adjustments[offset + j] = fix[offset + k];
                      else delete adjustments[offset + j];
                    });
                  }
                  save(reordered);
                  paint(adjustments);
                  suggest("");
                  uncertain.forEach((i) => locked.current.add(i));
                  flag([]);
                  warn("方向已校正，請確認顏色。");
                }}
              >
                套用建議方向
              </button>
            )}
            {page === "scan" && (
              <ScanGuide
                from={aligned ? target : previousPose}
                to={target}
                state={state}
              />
            )}
            <article>
              <div className="row">
                <b>掃描進度</b>
                <strong>{count} / 6</strong>
              </div>
              <div className="faces">
                {names.map((n, i) => (
                  <button
                    key={i}
                    disabled={page === "scan"}
                    className={
                      (i === face ? "selected " : "") +
                      (uncertain.includes(i) ? "suspect" : "")
                    }
                    onClick={() => {
                      select(i);
                      pick(-1);
                      set(faces[i] ? "edit" : "scan");
                    }}
                  >
                    <span>{tiles(i)}</span>
                    {n}面
                  </button>
                ))}
              </div>
            </article>
            {page === "scan" ? (
              <div className="auto">
                <strong role="status">
                  {ready ? scan.tip : "正在開啟相機…"}
                </strong>
                <progress aria-label="自動掃描" max={1} value={scan.progress} />
              </div>
            ) : (
              <button className="primary" onClick={proceed}>
                確認，開始解方塊
              </button>
            )}
            {page === "scan" && (
              <div className="row">
                {single ? (
                  <button
                    onClick={() => {
                      rescan(false);
                      set("edit");
                      warn("");
                    }}
                  >
                    返回修色
                  </button>
                ) : (
                  <button
                    disabled={!cursor}
                    onClick={() => {
                      const prev = cursor - 1,
                        side = frontOf(path[prev]);
                      locked.current.delete(side);
                      save(faces.map((s, i) => (i === side ? null : s)));
                      advance(prev);
                      select(side);
                    }}
                  >
                    重掃上一面
                  </button>
                )}
                <button
                  onClick={() => {
                    advance(0);
                    locked.current.clear();
                    flag([]);
                    rescan(false);
                    select(0);
                    save(empty());
                    paint({});
                    warn("");
                    suggest("");
                  }}
                >
                  從頭掃描
                </button>
              </div>
            )}
            {page === "edit" && (
              <button
                onClick={() => {
                  rescan(true);
                  advance(0);
                  suggest("");
                  set("scan");
                  warn("");
                }}
              >
                <RotateCcw size={17} />
                重掃這一面
              </button>
            )}
          </>
        )}
      </aside>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
