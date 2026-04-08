const COLS = 17;
const ROWS = 9;
const CHARS = ".o+=*BOX@%&#/^";

const CHAR_CLASS = {
  ".": "c-dot",
  o: "c-o",
  "+": "c-plus",
  "=": "c-eq",
  "*": "c-star",
  B: "c-B",
  O: "c-O",
  X: "c-X",
  "@": "c-at",
  "%": "c-pct",
  "#": "c-hash",
  "/": "c-slash",
  "^": "c-caret",
  S: "c-start",
  E: "c-end",
};

// ── Hash & PRNG ───────────────────────────────────────────────

function hashMsg(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++)
    h = (((h << 5) + h) ^ s.charCodeAt(i)) >>> 0;
  return h;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s ^= s >> 17;
    s ^= s << 5;
    return (s >>> 0) / 0xffffffff;
  };
}

// ── Bishop's walk ─────────────────────────────────────────────

function bishop(msg) {
  const g = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
  let x = Math.floor(COLS / 2),
    y = Math.floor(ROWS / 2);
  const sx = x,
    sy = y;
  const r = seededRand(hashMsg(msg));
  const steps = 64 + msg.length * 4;
  for (let i = 0; i < steps; i++) {
    x = Math.max(0, Math.min(COLS - 1, x + (r() < 0.5 ? -1 : 1)));
    y = Math.max(0, Math.min(ROWS - 1, y + (r() < 0.5 ? -1 : 1)));
    g[y][x]++;
  }
  return { g, maxV: Math.max(...g.flat()), sx, sy, ex: x, ey: y };
}

// ── DOM helpers ───────────────────────────────────────────────

function span(text, cls) {
  const s = document.createElement("span");
  s.textContent = text;
  if (cls) s.className = cls;
  return s;
}

function makeLine(...spans) {
  const d = document.createElement("div");
  d.className = "line";
  spans.forEach(([t, c]) => d.appendChild(span(t, c)));
  return d;
}

// ── Build keygen output ───────────────────────────────────────

function buildOutput(msg) {
  const h = hashMsg(msg);
  const hex = h.toString(16).toUpperCase().padStart(8, "0");
  const b64 = btoa(msg + hex)
    .replace(/=/g, "")
    .substring(0, 43);
  const { g, maxV, sx, sy, ex, ey } = bishop(msg);
  const frag = document.createDocumentFragment();

  const pl = (t, c) => frag.appendChild(makeLine([t, c || "c-dim"]));

  pl("Generating public/private rsa key pair.");
  pl("The key fingerprint is:");
  pl("SHA256:" + b64 + " " + msg, "c-orng");
  pl("The key's randomart image is:");
  pl("+---[RSA 2048]----+", "c-bord");

  for (let row = 0; row < ROWS; row++) {
    const d = document.createElement("div");
    d.className = "line";
    d.appendChild(span("|", "c-bord"));

    for (let col = 0; col < COLS; col++) {
      let ch, cls;
      if (col === sx && row === sy) {
        ch = "S";
        cls = "c-start";
      } else if (col === ex && row === ey) {
        ch = "E";
        cls = "c-end";
      } else {
        const v = g[row][col];
        if (!v) {
          ch = "\u00b7";
          cls = "c-empty";
        } else {
          const idx = Math.round((v / maxV) * (CHARS.length - 1));
          ch = CHARS[Math.max(0, Math.min(CHARS.length - 1, idx))];
          cls = CHAR_CLASS[ch] || "";
        }
      }
      d.appendChild(span(ch, cls));
    }

    d.appendChild(span("|", "c-bord"));
    frag.appendChild(d);
  }

  pl("+----[SHA256]-----+", "c-bord");
  frag.appendChild(document.createElement("div"));
  return frag;
}

// ── Prompt line ───────────────────────────────────────────────

function promptLine(cmd) {
  return makeLine(
    ["ashley@agora", "c-p1"],
    [":", "c-dim"],
    ["~", "c-p2"],
    ["$ ", ""],
    [cmd, ""]
  );
}

// ── Command runner ────────────────────────────────────────────

function runCommand(raw) {
  const cmd = raw.trim();
  output.appendChild(promptLine(cmd));

  if (!cmd) {
    scrollBottom();
    return;
  }

  const q = cmd.match(/ssh-keygen.*?-C\s+"([^"]+)"/);
  const u = cmd.match(/ssh-keygen.*?-C\s+(\S+)/);
  let msg;

  if (q) {
    msg = q[1];
  } else if (u) {
    msg = u[1];
  } else if (cmd.startsWith("ssh-keygen")) {
    output.appendChild(
      makeLine(['usage: ssh-keygen -t rsa -b 2048 -C "your message"', "c-err"])
    );
    scrollBottom();
    return;
  } else {
    msg = cmd;
  }

  output.appendChild(buildOutput(msg));
  scrollBottom();
}

// ── Init ──────────────────────────────────────────────────────

const output = document.getElementById("output");
const typedText = document.getElementById("typed-text");
const screen = document.getElementById("screen");
const mobileInput = document.getElementById("mobile-input");
const mobileSend = document.getElementById("mobile-send");
let buf = "";

function scrollBottom() {
  screen.scrollTop = screen.scrollHeight;
}

// Desktop: keydown on the focusable screen div
screen.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    runCommand(buf);
    buf = "";
    typedText.textContent = "";
  } else if (e.key === "Backspace") {
    buf = buf.slice(0, -1);
    typedText.textContent = buf;
  } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
    buf += e.key;
    typedText.textContent = buf;
  }
  e.preventDefault();
});

screen.addEventListener("click", () => screen.focus());

// Mobile: native <input> + send button
function submitMobile() {
  const val = mobileInput.value;
  mobileInput.value = "";
  runCommand(val);
}

mobileInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") submitMobile();
});

mobileSend.addEventListener("click", submitMobile);
mobileSend.addEventListener("touchend", (e) => {
  e.preventDefault();
  submitMobile();
});

// Welcome
output.appendChild(
  makeLine([
    "Last login: " + new Date().toDateString() + " on ttys000",
    "c-dim",
  ])
);
output.appendChild(makeLine(["tip: type a message", "c-dimmer"]));
output.appendChild(document.createElement("div"));

screen.focus();
