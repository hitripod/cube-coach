import { useEffect, useRef } from "react";
export function Buddy() {
  return (
    <svg
      viewBox="0 0 360 270"
      className="buddy"
      aria-label="微笑揮手的方塊教練"
      role="img"
    >
      <defs>
        {["#ff5854", "#ffcc36", "#508cff", "#25c597", "#ff913b", "#fffcf1"].map(
          (c, i) => (
            <linearGradient key={c} id={"g" + i} x2=".15" y2="1">
              <stop stopColor={c} />
              <stop
                offset="1"
                stopColor={
                  [
                    "#ee393c",
                    "#ffa915",
                    "#3363e0",
                    "#07ac87",
                    "#ff632e",
                    "#ffe7d8",
                  ][i]
                }
              />
            </linearGradient>
          ),
        )}
        <path id="star" d="M0 -17Q3 -3 14 0Q3 3 0 17Q-3 3 -14 0Q-3 -3 0 -17" />
      </defs>
      <ellipse cx="180" cy="250" rx="87" ry="9" fill="#e59b68" opacity=".24" />
      <g
        stroke="#43263a"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g stroke="none">
          <use href="#star" fill="#ffae13" transform="translate(53 91)" />
          <use
            href="#star"
            fill="#ffc329"
            transform="translate(302 181) scale(.8)"
          />
          <use
            href="#star"
            fill="#ff8361"
            transform="translate(235 23) scale(.55)"
          />
        </g>
        <path d="M280 56l7-17m10 28 16-10" stroke="#ff704e" strokeWidth="7" />
        <g transform="rotate(-9 175 141)">
          <path
            d="M131 198q-5 49-31 23M200 203q6 45 30 28M105 143q-29-4-42 19M250 139q26 14 37-21"
            fill="none"
            strokeWidth="11"
          />
          <g fill="url(#g5)">
            <ellipse
              cx="101"
              cy="223"
              rx="21"
              ry="13"
              transform="rotate(22 101 223)"
            />
            <ellipse
              cx="226"
              cy="232"
              rx="21"
              ry="13"
              transform="rotate(-18 226 232)"
            />
            <path d="M75 165q-4-16-19-13-22 6-15 22 2 5 8 4 7 10 16 4 12 0 10-17Z" />
            <path d="M275 126q-19-11-12-32 5-12 12 1l-2-19q1-14 12-6l4 17 6-16q9-8 12 4l-5 19q16-12 15 2-9 41-42 30Z" />
            <path d="M275 95q15 1 14 13" fill="none" strokeWidth="3" />
          </g>
          <path
            d="M92 57Q92 48 105 45L151 30Q157 28 166 30L260 50Q270 53 270 65V181Q270 191 262 195L226 211Q221 214 207 213L101 203Q92 202 92 191Z"
            fill="#452737"
          />
          {[
            [0, 1, 2, 3, 5, 0, 1, 3, 2],
            [2, 0, 1, 1, 2, 3, 0, 4, 1],
            [3, 1, 4, 2, 0, 3, 4, 2, 0],
          ].map((arr, k) => (
            <g
              key={k}
              transform={
                [
                  "matrix(1 .085 0 1.11 94 52)",
                  "matrix(.37 -.17 0 1.1 224 63)",
                  "matrix(.91 .083 -.43 .16 151 31)",
                ][k]
              }
              stroke="none"
            >
              {arr.map((c, i) => (
                <g
                  key={i}
                  transform={
                    "translate(" +
                    (i % 3) * 43 +
                    " " +
                    Math.floor(i / 3) * 45 +
                    ")"
                  }
                >
                  <rect
                    width="40"
                    height="42"
                    rx="7"
                    fill={"url(#g" + c + ")"}
                  />
                  <path
                    d="M5 14Q5 5 13 5H30"
                    fill="none"
                    stroke="#fff"
                    strokeOpacity=".42"
                    strokeWidth="3"
                  />
                </g>
              ))}
            </g>
          ))}
          <g transform="translate(157 132) rotate(5)">
            <rect
              x="-62"
              y="-36"
              width="124"
              height="72"
              rx="33"
              fill="#fffaf1"
              strokeWidth="3.5"
            />
            {[-1, 1].map((d) => (
              <g key={d} stroke="none">
                <ellipse cx={d * 28} cy="-5" rx="8" ry="12" fill="#392035" />
                <circle cx={d * 28 - 2} cy="-10" r="3" fill="white" />
                <ellipse cx={d * 41} cy="10" rx="9" ry="5" fill="#ffaaa2" />
              </g>
            ))}
            <path
              d="M-12 6Q0 11 12 6C11 27 -11 27 -12 6Z"
              fill="#ff747d"
              strokeWidth="4"
            />
          </g>
        </g>
      </g>
    </svg>
  );
}
export function Arrow({ move }: { move: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 300, 300);
    const f = move[0],
      rev = move.endsWith("'"),
      arc = "FB".includes(f);
    const flip = rev !== "LDB".includes(f);
    ctx.translate(150, 150);
    if (!arc) {
      if ("RL".includes(f)) ctx.rotate(Math.PI / 2);
      ctx.translate(0, ("RU".includes(f) ? -1 : 1) * 98);
    }
    if (flip) ctx.scale(-1, 1);
    const path = new Path2D(
      arc
        ? "M-116 48A126 126 0 1 1 126 0L146 -4 115 64 69 6 91 3A92 92 0 1 0 -85 35Z"
        : "M-142 0L-72 -40 -75 -19Q39 -35 135 -5L135 14Q30 0 -75 21L-72 40Z",
    );
    const grad = ctx.createLinearGradient(-130, -50, 130, 20);
    ["#31dffa", "#368aff", "#8053ff"].forEach((c, i) =>
      grad.addColorStop(i / 2, c),
    );
    ctx.globalAlpha = 0.84;
    ctx.fillStyle = grad;
    ctx.strokeStyle = "white";
    ctx.lineWidth = 3;
    ctx.translate(0, 6);
    ctx.fillStyle = "#242d9b";
    ctx.fill(path);
    ctx.translate(0, -6);
    ctx.fillStyle = grad;
    ctx.fill(path);
    ctx.stroke(path);
  }, [move]);
  return <canvas width="600" height="600" ref={ref} />;
}
