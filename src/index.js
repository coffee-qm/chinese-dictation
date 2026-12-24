const $ = (id) => document.getElementById(id),
  synth = window.speechSynthesis,
  fields = ["words", "order", "limit", "repeat", "rate", "wait", "voice"];
let voices = [],
  quiz = [],
  idx = 0,
  token = 0,
  active = false,
  paused = false,
  timer = null,
  remaining = 0,
  config = {},
  saved = {};
try {
  saved = JSON.parse(localStorage.getItem("dictation-v1") || "{}");
} catch (e) {}
for (const k of fields)
  if (k !== "voice" && saved[k] != null) $(k).value = saved[k];
function words() {
  return [
    ...new Set(
      $("words")
        .value.split(/[\s,，、;；]+/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
}
function save() {
  $("count").textContent = "共 " + words().length + " 个不重复词语";
  try {
    localStorage.setItem(
      "dictation-v1",
      JSON.stringify(Object.fromEntries(fields.map((k) => [k, $(k).value]))),
    );
  } catch (e) {}
}
function loadVoices() {
  let old = $("voice").value || saved.voice || "";
  voices = synth.getVoices().filter((v) => /^zh|cmn/i.test(v.lang));
  $("voice").replaceChildren(
    new Option("系统默认中文", ""),
    ...voices.map((v) => new Option(v.name + " (" + v.lang + ")", v.voiceURI)),
  );
  if (voices.some((v) => v.voiceURI === old)) $("voice").value = old;
}
if (synth) {
  loadVoices();
  synth.onvoiceschanged = loadVoices;
} else
  $("notice").textContent = "此浏览器不支持语音合成，请使用 Chrome 或 Edge。";
fields.forEach((k) => $(k).addEventListener("input", save));
save();
function number(k, min, max) {
  return Math.max(min, Math.min(max, Math.floor(Number($(k).value) || min)));
}
function settings() {
  return {
    voice: $("voice").value,
    rate: Number($("rate").value),
    repeat: number("repeat", 1, 5),
    wait: number("wait", 1, 120),
  };
}
function cancel() {
  token++;
  clearTimeout(timer);
  if (synth) synth.cancel();
}
function speak(text, c, t, done) {
  if (t !== token) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "zh-CN";
  u.rate = c.rate;
  const v =
    voices.find((v) => v.voiceURI === c.voice) ||
    voices.find((v) => /^zh[-_]CN/i.test(v.lang)) ||
    voices[0];
  if (v) u.voice = v;
  u.onend = () => {
    if (t === token) done();
  };
  u.onerror = (e) => {
    if (t !== token) return;
    $("notice").textContent =
      "语音播放失败：" + e.error + "。请检查系统中文语音或更换浏览器。";
    if (active) {
      paused = true;
      controls();
      $("prompt").textContent = "语音失败，请重试";
    }
  };
  synth.speak(u);
}
function controls() {
  for (const k of ["prev", "again", "pause", "next", "stop"])
    $(k).disabled = !active;
  $("prev").disabled = !active || idx === 0;
  $("pause").textContent = paused ? "继续" : "暂停";
  $("test").disabled = active;
}
function play() {
  cancel();
  paused = false;
  controls();
  const t = token;
  $("position").textContent = `第 ${idx + 1} 题 / 共 ${quiz.length} 题`;
  $("progress").max = quiz.length;
  $("progress").value = idx + 1;
  $("prompt").textContent = "请听词语并书写";
  $("timer").textContent = "正在朗读";
  let n = 0;
  function read() {
    speak(quiz[idx], config, t, () => {
      n++;
      if (n < config.repeat) timer = setTimeout(read, 1500);
      else {
        remaining = config.wait;
        tick(t);
      }
    });
  }
  read();
}
function tick(t) {
  if (t !== token) return;
  $("timer").textContent = "书写倒计时：" + remaining + " 秒";
  if (remaining === 0) {
    advance();
    return;
  }
  timer = setTimeout(() => {
    remaining--;
    tick(t);
  }, 1000);
}
function finish() {
  cancel();
  active = false;
  paused = false;
  controls();
  $("prompt").textContent = "听写结束";
  $("timer").textContent = "";
  $("answers").textContent = quiz.map((w, i) => `${i + 1}. ${w}`).join("\n");
}
function advance() {
  if (idx + 1 >= quiz.length) finish();
  else {
    idx++;
    play();
  }
}
$("start").onclick = () => {
  if (!synth) return;
  quiz = words();
  if (!quiz.length) {
    $("notice").textContent = "请先输入词语";
    return;
  }
  if ($("order").value === "random")
    for (let i = quiz.length - 1; i > 0; i--) {
      let j = Math.floor(Math.random() * (i + 1));
      [quiz[i], quiz[j]] = [quiz[j], quiz[i]];
    }
  let limit = number("limit", 0, quiz.length);
  if (limit) quiz = quiz.slice(0, limit);
  config = settings();
  idx = 0;
  active = true;
  $("notice").textContent = "";
  $("answers").textContent = "";
  save();
  play();
};
$("test").onclick = () => {
  if (!synth) return;
  cancel();
  $("notice").textContent = "";
  speak("你好，欢迎使用语文听写助手。", settings(), token, () => {});
};
$("pause").onclick = () => {
  if (paused) play();
  else {
    cancel();
    paused = true;
    controls();
    $("timer").textContent = "已暂停，继续时重新朗读本题";
  }
};
$("again").onclick = play;
$("prev").onclick = () => {
  if (idx > 0) {
    idx--;
    play();
  }
};
$("next").onclick = advance;
$("stop").onclick = finish;
controls();
