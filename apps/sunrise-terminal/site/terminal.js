/* ============================================================
   Sunrise Terminal - v2
   A browser terminal that evaluates JavaScript with the
   browser's own JS engine. No dependencies, no build step.
   ============================================================ */
(function () {
  "use strict";

  const HISTORY_KEY = "sunrise-terminal-history";
  const QUOTES = [
    "Ship it. Then make it better.",
    "Make it work, make it right, make it fast.",
    "Build in public. Learn in public.",
    "Talk is cheap. Show me the code.",
    "Stay curious. Look up.",
  ];

  const $output = document.getElementById("output");
  const $prompt = document.getElementById("prompt");
  const $input = document.getElementById("input");
  const $inputRow = document.getElementById("inputRow");
  const $screen = document.getElementById("screen");
  const $scene = document.querySelector(".scene");
  const $bgVideo = document.getElementById("bgVideo");
  const $bgSwitch = document.getElementById("bgSwitch");

  const BG_KEY = "sunrise-terminal-bg";
  const BACKGROUNDS = {
    sunrise: { label: "minimal CSS sunrise (default)" },
    clouds:  { label: "sunrise above the clouds (video)", src: "media/clouds.mp4", poster: "media/clouds-poster.webp" },
    meadow:  { label: "tree on a meadow (video)",         src: "media/meadow.mp4", poster: "media/meadow-poster.webp" },
  };
  let currentBg = "sunrise";

  const engine = detectEngine();
  let history = loadHistory();
  let histIndex = history.length;
  let draft = "";
  let running = false;

  // ---------------------------------------------------------------- output

  /** Append one line made of segments: [text, className] or plain strings. */
  function print(...segments) {
    const line = document.createElement("div");
    line.className = "line";
    for (const seg of segments) {
      if (seg == null) continue;
      if (typeof seg === "string") {
        line.appendChild(document.createTextNode(seg));
      } else {
        const span = document.createElement("span");
        span.textContent = seg[0];
        if (seg[1]) span.className = seg[1];
        if (seg[2]) span.style.color = seg[2];
        line.appendChild(span);
      }
    }
    $output.appendChild(line);
    scrollDown();
    return line;
  }

  function printSegments(segs) { print(...segs); }
  function blank() { print(" "); }
  function scrollDown() { $screen.scrollTop = $screen.scrollHeight; }

  // ---------------------------------------------------------------- prompt

  function time() {
    const d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function promptSegments() {
    return [
      ["+-- ", "muted"],
      [time() + " ", "cyan"],
      ["~/sunrise", "green"],
      [" (js:" + engine + ")", "purple"],
    ];
  }

  function renderPrompt() {
    $prompt.replaceChildren();
    for (const [text, cls] of promptSegments()) {
      const s = document.createElement("span");
      s.textContent = text;
      s.className = cls;
      $prompt.appendChild(s);
    }
  }

  // ---------------------------------------------------------------- banner

  function greeting() {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  }

  // peach -> pink -> lavender, one colour per character
  const STOPS = [[255, 217, 154], [255, 158, 158], [201, 167, 255]];
  function gradient(text, cls = "") {
    const n = Math.max(text.length - 1, 1);
    return [...text].map((ch, i) => {
      const t = (i / n) * (STOPS.length - 1);
      const k = Math.min(Math.floor(t), STOPS.length - 2);
      const f = t - k;
      const [r, g, b] = STOPS[k].map((c, j) => Math.round(c + (STOPS[k + 1][j] - c) * f));
      return [ch, cls, `rgb(${r}, ${g}, ${b})`];
    });
  }

  function banner() {
    const bar = "+==============================================+";
    print(...gradient(bar));
    print(...gradient("   >>>  " + greeting(), "bold"));
    print(...gradient(bar));
    const d = new Date();
    const date = d.toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "short", year: "numeric" });
    print("  ", ["DATE:", "muted"], " " + date + "   ", ["TIME:", "muted"], " " + time());
    print("  ", ['"' + QUOTES[Math.floor(Math.random() * QUOTES.length)] + '"', "purple italic"]);
    print("  ", ["Type JavaScript to run it, or ", "muted"], ["help", "yellow"], [" for commands.", "muted"]);
    blank();
  }

  // ---------------------------------------------------------------- value formatting

  function fmt(value, depth = 0, seen = new WeakSet()) {
    const t = typeof value;
    if (value === null) return [["null", "muted"]];
    if (t === "undefined") return [["undefined", "muted"]];
    if (t === "string") return [[JSON.stringify(value), "green"]];
    if (t === "number" || t === "bigint") return [[String(value) + (t === "bigint" ? "n" : ""), "orange"]];
    if (t === "boolean") return [[String(value), "purple"]];
    if (t === "symbol") return [[value.toString(), "yellow"]];
    if (t === "function") {
      const kind = /^class\s/.test(Function.prototype.toString.call(value)) ? "class" : "f";
      return [["[" + kind + " " + (value.name || "anonymous") + "]", "cyan"]];
    }

    // objects
    if (seen.has(value)) return [["[Circular]", "muted"]];
    if (value instanceof Error) return [[value.name + ": " + value.message, "red"]];
    if (value instanceof Date) return [[isNaN(value) ? "Invalid Date" : value.toISOString(), "purple"]];
    if (value instanceof RegExp) return [[String(value), "red"]];
    if (typeof Node !== "undefined" && value instanceof Node) {
      const tag = value.nodeName.toLowerCase();
      const id = value.id ? "#" + value.id : "";
      const cls = typeof value.className === "string" && value.className ? "." + value.className.trim().split(/\s+/).join(".") : "";
      return [["<" + tag + id + cls + ">", "cyan"]];
    }
    if (value instanceof Promise) return [["Promise {…}", "cyan"]];
    if (depth > 2) return [[Array.isArray(value) ? "[Array]" : "[Object]", "muted"]];

    seen.add(value);
    const out = [];
    const MAX = 50;

    if (Array.isArray(value)) {
      out.push("[");
      value.slice(0, MAX).forEach((v, i) => {
        if (i) out.push(", ");
        out.push(...fmt(v, depth + 1, seen));
      });
      if (value.length > MAX) out.push(["… " + (value.length - MAX) + " more", "muted"]);
      out.push("]");
    } else if (value instanceof Map || value instanceof Set) {
      const isMap = value instanceof Map;
      out.push([(isMap ? "Map" : "Set") + "(" + value.size + ") ", "muted"], "{");
      let i = 0;
      for (const entry of value) {
        if (i >= MAX) { out.push(", ", ["…", "muted"]); break; }
        if (i++) out.push(", ");
        if (isMap) out.push(...fmt(entry[0], depth + 1, seen), " => ", ...fmt(entry[1], depth + 1, seen));
        else out.push(...fmt(entry, depth + 1, seen));
      }
      out.push("}");
    } else {
      const ctor = value.constructor && value.constructor.name;
      if (ctor && ctor !== "Object") out.push([ctor + " ", "muted"]);
      let keys;
      try { keys = Object.keys(value); } catch { keys = []; }
      out.push("{");
      keys.slice(0, MAX).forEach((k, i) => {
        out.push(i ? ", " : " ");
        out.push([/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k), "cyan"], ": ");
        let v;
        try { v = value[k]; } catch (e) { v = e; }
        out.push(...fmt(v, depth + 1, seen));
      });
      if (keys.length > MAX) out.push(", ", ["…", "muted"]);
      out.push(keys.length ? " }" : "}");
    }
    return out;
  }

  /** console-style: strings are printed raw, everything else formatted */
  function fmtArgs(args, cls) {
    const segs = [];
    args.forEach((a, i) => {
      if (i) segs.push(" ");
      if (typeof a === "string") segs.push([a, cls || ""]);
      else segs.push(...fmt(a));
    });
    return segs;
  }

  // ---------------------------------------------------------------- console capture

  ["log", "info", "debug", "warn", "error"].forEach((level) => {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      original(...args);
      const cls = level === "error" ? "red" : level === "warn" ? "yellow" : "";
      const prefix = level === "error" ? [["✖ ", "red"]] : level === "warn" ? [["⚠ ", "yellow"]] : [];
      printSegments([...prefix, ...fmtArgs(args, cls)]);
    };
  });

  const originalClear = console.clear.bind(console);
  console.clear = () => { originalClear(); $output.replaceChildren(); };

  window.addEventListener("error", (e) => {
    printError(e.error || e.message);
  });
  window.addEventListener("unhandledrejection", (e) => {
    printSegments([["Uncaught (in promise) ", "red"], ...errorSegs(e.reason)]);
  });

  function errorSegs(err) {
    if (err instanceof Error) return [[err.name + ": " + err.message, "red"]];
    return fmt(err);
  }
  function printError(err) {
    printSegments([["Uncaught ", "red"], ...errorSegs(err)]);
  }

  // ---------------------------------------------------------------- JS evaluation

  const globalEval = eval; // indirect eval -> runs in global scope

  /**
   * Make top-level `let`/`const`/`class` persist between commands by
   * turning them into `var` (which an indirect eval puts on window).
   */
  function hoistDeclarations(code) {
    return code
      .replace(/^(\s*)(?:let|const)(\s+)/gm, "$1var$2")
      .replace(/^(\s*)class\s+([A-Za-z_$][\w$]*)/gm, "$1var $2 = class $2");
  }

  function compile(code) {
    const src = hoistDeclarations(code);
    const trimmed = code.trim();

    // `{ a: 1 }` should be an object, not a block
    if (/^\{[\s\S]*\}$/.test(trimmed)) {
      try {
        new Function("return (" + trimmed + ")"); // syntax check only
        return () => globalEval("(" + trimmed + ")");
      } catch { /* it's a block - fall through */ }
    }

    if (/\bawait\b/.test(code)) {
      // try as a single expression first, so we get its value
      try {
        new Function("return (async () => (" + trimmed.replace(/;+\s*$/, "") + "))");
        return () => globalEval("(async () => (" + trimmed.replace(/;+\s*$/, "") + "))()");
      } catch {
        return () => globalEval("(async () => {\n" + src + "\n})()");
      }
    }
    return () => globalEval(src);
  }

  async function runJS(code) {
    let result;
    try {
      result = compile(code)();
      if (result instanceof Promise) {
        $inputRow.classList.add("busy");
        result = await result;
      }
    } catch (err) {
      printError(err);
      return;
    } finally {
      $inputRow.classList.remove("busy");
    }
    window.$_ = result; // last result, like a REPL
    printSegments([["← ", "muted"], ...fmt(result)]);
  }

  // ---------------------------------------------------------------- built-in commands

  const commands = {
    help: {
      desc: "show this help",
      run() {
        print(["Built-in commands", "yellow bold"]);
        for (const [name, c] of Object.entries(commands)) {
          print("  ", [name.padEnd(10), "cyan"], [c.desc, "muted"]);
        }
        blank();
        print(["Everything else is JavaScript", "yellow bold"]);
        print("  ", ["1 + 2", "green"], ["              → 3", "muted"]);
        print("  ", ["const xs = [1,2,3]", "green"], ["  → stays defined", "muted"]);
        print("  ", ["xs.map(x => x * 2)", "green"]);
        print("  ", ["await fetch('/').then(r => r.status)", "green"]);
        print("  ", ["$_", "green"], ["                 → last result", "muted"]);
        blank();
        print(["Keys", "yellow bold"]);
        print("  ", ["Enter".padEnd(14), "cyan"], ["run", "muted"]);
        print("  ", ["Shift+Enter".padEnd(14), "cyan"], ["new line", "muted"]);
        print("  ", ["↑ / ↓".padEnd(14), "cyan"], ["history", "muted"]);
        print("  ", ["Tab".padEnd(14), "cyan"], ["autocomplete", "muted"]);
        print("  ", ["Ctrl+L".padEnd(14), "cyan"], ["clear screen", "muted"]);
        print("  ", ["Ctrl+C".padEnd(14), "cyan"], ["cancel line", "muted"]);
      },
    },
    clear:   { desc: "clear the screen", run() { $output.replaceChildren(); } },
    cls:     { desc: "same as clear",    run() { $output.replaceChildren(); } },
    date:    { desc: "print date and time", run() { print([new Date().toString(), "purple"]); } },
    echo:    { desc: "print text", run(args) { print(args); } },
    history: {
      desc: "list past commands (-c to clear)",
      run(args) {
        if (args.trim() === "-c") {
          history = []; histIndex = 0; saveHistory();
          print(["history cleared", "muted"]);
          return;
        }
        history.forEach((h, i) => print([String(i + 1).padStart(4) + "  ", "muted"], h));
      },
    },
    engine:  {
      desc: "show JS engine info",
      run() {
        print(["engine   ", "muted"], [engine, "cyan"]);
        print(["agent    ", "muted"], navigator.userAgent);
        print(["language ", "muted"], navigator.language);
        print(["cores    ", "muted"], [String(navigator.hardwareConcurrency || "?"), "orange"]);
      },
    },
    bg: {
      desc: "switch background: bg sunrise | clouds | meadow",
      run(args) {
        const name = args.trim();
        if (!name) {
          for (const [key, b] of Object.entries(BACKGROUNDS)) {
            print("  ", [key === currentBg ? "● " : "  ", "yellow"], [key.padEnd(10), "cyan"], [b.label, "muted"]);
          }
          return;
        }
        if (!BACKGROUNDS[name]) {
          print(["unknown background '" + name + "'. Try: " + Object.keys(BACKGROUNDS).join(", "), "red"]);
          return;
        }
        setBackground(name);
        print(["background → " + name, "muted"]);
      },
    },
    sunrise: { desc: "watch the sun rise again", run() { setBackground("sunrise"); replaySunrise(); } },
    banner:  { desc: "show the greeting again",  run() { banner(); } },
  };

  // ---------------------------------------------------------------- backgrounds

  function setBackground(name, { save = true } = {}) {
    const bg = BACKGROUNDS[name] || BACKGROUNDS.sunrise;
    currentBg = BACKGROUNDS[name] ? name : "sunrise";
    $scene.dataset.bg = currentBg;

    if (bg.src) {
      if (!$bgVideo.src.endsWith(bg.src)) {
        $bgVideo.poster = bg.poster || "";
        $bgVideo.src = bg.src;
      }
      $bgVideo.play().catch(() => { /* autoplay blocked or file missing - 'error' handler reports */ });
      $scene.classList.add("video");
    } else {
      $scene.classList.remove("video");
      $bgVideo.pause();
    }

    $bgSwitch.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("active", b.dataset.bg === currentBg);
    });
    if (save) {
      try { localStorage.setItem(BG_KEY, currentBg); } catch { /* private mode */ }
    }
  }

  $bgVideo.addEventListener("error", () => {
    if (currentBg === "sunrise") return;
    print(["couldn't load " + BACKGROUNDS[currentBg].src + " - falling back to sunrise (see README)", "red"]);
    $bgVideo.removeAttribute("src");
    setBackground("sunrise");
  });

  $bgSwitch.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-bg]");
    if (!btn) return;
    setBackground(btn.dataset.bg);
    $input.focus();
  });

  function replaySunrise() {
    $scene.classList.add("replay");
    void $scene.offsetWidth; // restart CSS animations
    $scene.classList.remove("replay");
  }

  // ---------------------------------------------------------------- run a line

  async function submit() {
    const code = $input.value;
    // echo the prompt + command into the scrollback
    printSegments(promptSegments());
    const lines = code.split("\n");
    lines.forEach((l, i) => printSegments([[i === 0 ? "'-" : "  ", "muted"], [i === 0 ? "> " : "  ", "cyan"], l]));

    $input.value = "";
    autosize();

    if (code.trim()) {
      if (history[history.length - 1] !== code) history.push(code);
      if (history.length > 500) history = history.slice(-500);
      saveHistory();
    }
    histIndex = history.length;
    draft = "";

    const trimmed = code.trim();
    if (trimmed) {
      const [, name, rest = ""] = trimmed.match(/^(\S+)(?:\s+([\s\S]*))?$/);
      if (Object.prototype.hasOwnProperty.call(commands, name)) {
        commands[name].run(rest);
      } else {
        await runJS(code);
      }
    }
    renderPrompt();
    scrollDown();
    $input.focus();
  }

  // ---------------------------------------------------------------- autocomplete

  function complete() {
    const before = $input.value.slice(0, $input.selectionStart);
    const after = $input.value.slice($input.selectionEnd);
    const m = before.match(/((?:[A-Za-z_$][\w$]*\.)*)([A-Za-z_$][\w$]*)?$/);
    if (!m) return;
    const chain = m[1];
    const partial = m[2] || "";

    let target = window;
    let candidates;
    if (chain) {
      try { target = globalEval(chain.slice(0, -1)); } catch { return; }
      if (target == null) return;
      candidates = allKeys(target);
    } else {
      candidates = [...Object.keys(commands), ...allKeys(window),
        "await", "async", "function", "const", "let", "return", "typeof", "new"];
    }
    const matches = [...new Set(candidates)].filter((k) => k.startsWith(partial)).sort();
    if (!matches.length) return;

    const common = matches.reduce((a, b) => {
      let i = 0;
      while (i < a.length && a[i] === b[i]) i++;
      return a.slice(0, i);
    });

    if (matches.length === 1 || common.length > partial.length) {
      const insert = (matches.length === 1 ? matches[0] : common).slice(partial.length);
      $input.value = before + insert + after;
      const pos = before.length + insert.length;
      $input.setSelectionRange(pos, pos);
      autosize();
    } else {
      printSegments(promptSegments());
      print(["'-", "muted"], ["> ", "cyan"], $input.value);
      print(["  " + matches.slice(0, 80).join("  ") + (matches.length > 80 ? "  …" : ""), "muted"]);
    }
  }

  function allKeys(obj) {
    const keys = new Set();
    let o = Object(obj);
    let depth = 0;
    while (o && depth++ < 6) {
      try { Object.getOwnPropertyNames(o).forEach((k) => keys.add(k)); } catch { break; }
      o = Object.getPrototypeOf(o);
    }
    return [...keys].filter((k) => /^[A-Za-z_$][\w$]*$/.test(k));
  }

  // ---------------------------------------------------------------- input handling

  function autosize() {
    $input.style.height = "auto";
    $input.style.height = $input.scrollHeight + "px";
  }

  $input.addEventListener("input", autosize);

  $input.addEventListener("keydown", (e) => {
    const value = $input.value;
    const pos = $input.selectionStart;

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (running) return; // wait for the current command (e.g. an await) to finish
      running = true;
      submit().finally(() => { running = false; });
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      complete();
      return;
    }
    if (e.key === "ArrowUp" && !value.slice(0, pos).includes("\n")) {
      if (histIndex > 0) {
        e.preventDefault();
        if (histIndex === history.length) draft = value;
        histIndex--;
        setInput(history[histIndex]);
      }
      return;
    }
    if (e.key === "ArrowDown" && !value.slice(pos).includes("\n")) {
      if (histIndex < history.length) {
        e.preventDefault();
        histIndex++;
        setInput(histIndex === history.length ? draft : history[histIndex]);
      }
      return;
    }
    if (e.ctrlKey && (e.key === "l" || e.key === "L")) {
      e.preventDefault();
      $output.replaceChildren();
      return;
    }
    if (e.ctrlKey && (e.key === "c" || e.key === "C") && $input.selectionStart === $input.selectionEnd) {
      e.preventDefault();
      printSegments(promptSegments());
      print(["'-", "muted"], ["> ", "cyan"], value, ["^C", "muted"]);
      $input.value = "";
      histIndex = history.length;
      autosize();
    }
  });

  function setInput(text) {
    $input.value = text;
    autosize();
    $input.setSelectionRange(text.length, text.length);
  }

  // click anywhere on the screen to focus (but keep text selection working)
  $screen.addEventListener("mouseup", () => {
    if (!window.getSelection().toString()) $input.focus();
  });

  // ---------------------------------------------------------------- misc

  function detectEngine() {
    const ua = navigator.userAgent;
    if (/Firefox\//.test(ua)) return "SpiderMonkey";
    if (/Chrome\/|Chromium\/|Edg\//.test(ua)) return "V8";
    if (/Safari\//.test(ua)) return "JavaScriptCore";
    return "unknown";
  }

  function loadHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch { return []; }
  }
  function saveHistory() {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch { /* private mode */ }
  }

  // keep the prompt clock fresh
  setInterval(renderPrompt, 30 * 1000);

  // ---------------------------------------------------------------- boot
  let savedBg = "sunrise";
  try { savedBg = localStorage.getItem(BG_KEY) || "sunrise"; } catch { /* private mode */ }
  setBackground(savedBg, { save: false });
  banner();
  renderPrompt();
  autosize();
  $input.focus();
})();
