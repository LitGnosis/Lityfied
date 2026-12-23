(() => {
  "use strict";
  const fields = [
    ["brief-package", "Service of interest"],
    ["brief-industry", "Sector / campaign type"],
    ["brief-project", "Project or organization"],
    ["brief-audience", "Audience and goal"],
    ["brief-format", "Format or channel"],
    ["brief-date", "Target date"],
    ["brief-materials", "Materials I have permission to use"]
  ].map(([id, label]) => [document.getElementById(id), label]);
  const output = document.getElementById("brief-preview");
  const copy = document.getElementById("brief-copy");
  const feedback = document.getElementById("brief-feedback");
  const primary = document.getElementById("portfolio-email-brief");
  const openEmail = document.getElementById("brief-open-email");
  const editor = document.getElementById("brief-fields");
  const panel = document.getElementById("brief-builder");
  if (!output || !copy || !feedback || !primary || !openEmail || !editor || !panel || fields.some(([field]) => !field)) return;

  const originalEmail = primary.getAttribute("href");
  const subject = "Lityfied creative brief";
  const maxMailtoLength = 1800;

  const update = () => {
    output.value = fields.map(([field, label]) => {
      const value = field.value.trim();
      return label + ":" + (value ? " " + value.replace(/\r?\n/g, "\n  ") : "");
    }).join("\n");

    const hasDetail = fields.some(([field]) => field.value.trim() !== "");
    const params = new URLSearchParams({ subject, cc: "litgnosisllc@gmail.com", body: output.value.replace(/\n/g, "\r\n") });
    const emailUrl = "mailto:hello@litgnosis.com?" + params.toString().replace(/\+/g, "%20");
    const tooLong = hasDetail && emailUrl.length > maxMailtoLength;
    primary.setAttribute("href", tooLong ? "#brief-builder" : hasDetail ? emailUrl : originalEmail);
    primary.textContent = tooLong ? "Copy this brief for webmail" : "Email a project brief";
    openEmail.hidden = !hasDetail || tooLong;
    if (openEmail.hidden) openEmail.removeAttribute("href");
    else openEmail.setAttribute("href", emailUrl);
    return tooLong;
  };

  primary.addEventListener("click", () => {
    if (primary.getAttribute("href") === "#brief-builder") {
      panel.open = true;
      copy.focus();
      feedback.textContent = "This brief is too long for an email link. Copy it into webmail instead.";
    }
  });

  fields.forEach(([field]) => field.addEventListener("input", () => {
    const tooLong = update();
    feedback.textContent = tooLong ? "This brief is too long for an email link. Copy it into webmail instead." : "Ready to open in email or copy.";
  }));
  document.querySelectorAll("[data-brief-industry], [data-brief-package]").forEach(link => {
    link.addEventListener("click", () => {
      if (link.dataset.briefIndustry) fields[1][0].value = link.dataset.briefIndustry;
      if (link.dataset.briefPackage) fields[0][0].value = link.dataset.briefPackage;
      panel.open = true;
      update();
      feedback.textContent = "Selected. Add your project details and open or copy your brief.";
      fields[2][0].focus();
    });
  });
  window.addEventListener("pageshow", update);
  update();
  editor.hidden = false;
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
