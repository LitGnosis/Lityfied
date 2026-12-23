(() => {
  "use strict";
  const get = id => document.getElementById(id);
  const fields = [
    ["brief-intent", "Inquiry type"],
    ["brief-package", "Service of interest"],
    ["brief-industry", "Sector / campaign type"],
    ["brief-project", "Project or organization"],
    ["brief-audience", "Audience and goal"],
    ["brief-format", "Format or channel"],
    ["brief-date", "Target date"],
    ["brief-budget", "Estimated budget"],
    ["brief-region", "Market, language or territory"],
    ["brief-materials", "Materials I have permission to use"]
  ].map(([id, label]) => [get(id), label]);
  const output = get("brief-preview"), copy = get("brief-copy"), download = get("brief-download"), feedback = get("brief-feedback");
  const primary = get("portfolio-email-brief"), openEmail = get("brief-open-email"), editor = get("brief-fields");
  const panel = get("brief-builder"), subjectLabel = get("brief-subject");
  const intent = get("brief-intent"), service = get("brief-package"), industry = get("brief-industry"), project = get("brief-project");
  if (!output || !copy || !download || !feedback || !primary || !openEmail || !editor || !panel || !subjectLabel || fields.some(([field]) => !field)) return;
  const originalEmail = primary.getAttribute("href");
  const defaultSubject = "Lityfied creative brief";
  const subjects = new Map([
    ["Quote", "Lityfied quote request"], ["Creative brief", defaultSubject],
    ["Consultation request", "Lityfied consultation request"], ["Proposal request", "Lityfied production proposal request"],
    ["Partnership inquiry", "Lityfied partnership inquiry"]
  ]);
  const maxMailtoLength = 1800;

  // Route only fixed option keys. Never use arbitrary URL text as a recipient,
  // subject, or project field; nothing is sent or stored by the browser.
  const select = (selectEl, key, byValue = false) => {
    if (!key) return false;
    const option = Array.from(selectEl.options).find(o => byValue ? o.value === key : o.dataset.key === key);
    if (!option || !option.value) return false;
    selectEl.value = option.value;
    return true;
  };

  const update = () => {
    output.value = fields.map(([field, label]) => {
      const value = field.value.trim();
      return label + ":" + (value ? " " + value.replace(/\r?\n/g, "\n  ") : "");
    }).join("\n");
    download.disabled = !project.value.trim();
    const subject = subjects.get(intent.value) || defaultSubject;
    subjectLabel.textContent = subject;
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
  const refreshStatus = () => {
    const tooLong = update();
    feedback.textContent = tooLong ? "This brief is too long for an email link. Copy it into webmail instead." : "Ready to open in email or copy. Nothing has been sent.";
  };
  const openPanel = (focus = false) => {
    panel.open = true;
    refreshStatus();
    if (focus) project.focus();
  };
  primary.addEventListener("click", () => {
    if (primary.getAttribute("href") === "#brief-builder") {
      panel.open = true;
      copy.focus();
      feedback.textContent = "This brief is too long for an email link. Copy it into webmail instead.";
    }
  });
  fields.forEach(([field]) => {
    field.addEventListener("input", refreshStatus);
    field.addEventListener("change", refreshStatus);
  });
  document.querySelectorAll("[data-brief-industry], [data-brief-package], [data-brief-service], [data-brief-intent]").forEach(link => {
    link.addEventListener("click", event => {
      // Preserve Ctrl/Cmd-click and other default link behaviors; shared URLs
      // preselect the same allowlisted fields when opened in a new tab.
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const picked = [
        select(industry, link.dataset.briefIndustry, true),
        select(service, link.dataset.briefService),
        select(service, link.dataset.briefPackage, true),
        select(intent, link.dataset.briefIntent)
      ].some(Boolean);
      if (!picked) return;
      event.preventDefault();
      openPanel(true);
    });
  });
  window.addEventListener("pageshow", update);
  editor.hidden = false;
  copy.hidden = false;
  download.hidden = false;
  const incoming = new URLSearchParams(window.location.search);
  if ([select(industry, incoming.get("industry")), select(service, incoming.get("service")), select(intent, incoming.get("intent"))].some(Boolean)) openPanel();
  else update();
  download.addEventListener("click", () => {
    if (!project.value.trim()) return;
    const keys = ["intent","service","industry","project","audience","format","targetDate","budget","region","materials"];
    const brief = {schema:"lityfied-commercial-brief/v1",createdAt:new Date().toISOString(),fields:Object.fromEntries(fields.map(([field],i)=>[keys[i],field.value.trim()]))};
    // A portable user-initiated file; no server upload, account or automated send.
    const url = URL.createObjectURL(new Blob([JSON.stringify(brief,null,2)+"\n"],{type:"application/json"}));
    const link = document.createElement("a");
    link.href=url; link.download="lityfied-project-brief.json"; document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    feedback.textContent="Downloaded. You can attach this brief to your email. Nothing has been sent.";
  });
  copy.addEventListener("click", async () => {
    update();
    try {
      await navigator.clipboard.writeText(output.value);
      feedback.textContent = "Copied. Paste the brief into your email. Copying does not send it.";
    } catch {
      output.focus();
      output.select();
      feedback.textContent = "Brief selected. Use your browser’s Copy command.";
    }
  });
})();
