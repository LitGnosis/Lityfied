(() => {
  "use strict";
  const CARDS = [
    ["Awaken","Start with one thing you observed, not the story you told yourself about it."],
    ["Protect","Choose a limit you can keep without asking someone else to become a different person."],
    ["Evolve","Pick a small action you can finish before you revise the whole plan."],
    ["Awaken","Notice which part of the decision is a fact and which is an assumption."],
    ["Protect","Leave enough room in your yes for the commitments you already made."],
    ["Evolve","Change one repeatable action. Observe what actually follows."],
    ["Awaken","Name the choice you still have, even if it is smaller than the choice you wanted."],
    ["Protect","Try a clear answer before adding an explanation nobody asked for."],
    ["Evolve","Choose one thing to practice again, not one thing to prove."]
  ];
  const PHASES = ["Breathe in", "Hold gently", "Breathe out", "Rest gently"];
  const cardFor = (date) => CARDS[Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000)%CARDS.length];
  const phaseAt = (seconds) => seconds < 0 || seconds >= 64 ? null :
    {phase:PHASES[Math.floor(seconds/4)%4], remaining:4-(Math.floor(seconds)%4), round:Math.floor(seconds/16)+1};
  if (typeof module !== "undefined") module.exports = {cardFor, phaseAt};
  if (typeof document === "undefined") return;
  const panel = document.querySelector("[data-lit-ritual]");
  if (!panel) return;
  const [word, cue] = cardFor(new Date());
  const get = (key) => panel.querySelector("[data-"+key+"]");
  get("pillar").textContent = word;
  get("ritual-card").textContent = cue;
  const start = get("breathe-start"), stop = get("breathe-stop"), status = get("breathe-phase"), count = get("breathe-count");
  let handle, origin;
  function end(message) {
    clearInterval(handle);
    handle = undefined;
    status.textContent = message;
    count.textContent = "";
    start.disabled = false;
    stop.disabled = true;
  }
  function tick() {
    const current = phaseAt((performance.now()-origin)/1000);
    if (!current) { end("Practice complete. Return to your natural breath."); return; }
    const phase = current.phase + " · round " + current.round + " of 4";
    if (status.textContent!==phase) status.textContent = phase;
    count.textContent = current.remaining + " seconds";
  }
  start.addEventListener("click", () => {
    if (handle!==undefined) return;
    origin = performance.now();
    start.disabled = true;
    stop.disabled = false;
    tick();
    handle = setInterval(tick, 125);
    stop.focus();
  });
  stop.addEventListener("click", () => {
    end("Stopped. Breathe normally.");
    start.focus();
  });
  window.addEventListener("pagehide", () => { if(handle!==undefined)end("Stopped. Breathe normally."); });
  start.disabled = false;
})();
