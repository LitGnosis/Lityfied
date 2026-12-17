(() => {
  "use strict";
  const fields = [
    ["brief-project", "Project or organization"],
    ["brief-audience", "Audience and goal"],
    ["brief-format", "Format or channel"],
    ["brief-date", "Target date"],
    ["brief-materials", "Materials I have permission to use"]
  ].map(([id, label]) => [document.getElementById(id), label]);
  const output = document.getElementById("brief-preview");
  const copy = document.getElementById("brief-copy");
  const feedback = document.getElementById("brief-feedback");
  if (!output || !copy || !feedback || fields.some(([field]) => !field)) return;

  const update = () => {
    output.value = fields.map(([field, label]) => {
      const value = field.value.trim();
      return label + ":" + (value ? " " + value.replace(/\r?\n/g, "\n  ") : "");
    }).join("\n");
  };

  fields.forEach(([field]) => field.addEventListener("input", () => {
    update();
    feedback.textContent = "Ready to copy.";
  }));
  window.addEventListener("pageshow", update);
  update();
  copy.hidden = false;
  copy.addEventListener("click", async () => {
    update();
    try {
      await navigator.clipboard.writeText(output.value);
      feedback.textContent = "Copied. Paste the brief into your email.";
    } catch {
      output.focus();
      output.select();
      feedback.textContent = "Brief selected. Use your browser’s Copy command.";
    }
  });
})();
