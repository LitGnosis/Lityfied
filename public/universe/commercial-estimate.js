(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const root = $("studio-estimator-fields"), feedback = $("scope-feedback");
  const industry = $("scope-industry"), service = $("scope-service"), story = $("scope-story");
  if (!root || !$("brief-fields") || !industry || !service || !story) return;
  industry.replaceChildren(...Array.from($("brief-industry").options, o => o.cloneNode(true)));
  service.replaceChildren(...Array.from($("brief-package").options, o => o.cloneNode(true)));
  const languages = () => Array.from(root.querySelectorAll('.estimate-languages input:checked'), el => el.value);
  const money = new Intl.NumberFormat("en-US", { style:"currency",currency:"USD" });
  const number = id => {
    const input = $(id);
    return input.value !== "" && input.validity.valid && Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : null;
  };
  const calculate = () => {
    const count = languages().length, alternate = number("scope-other-cost"), studio = number("scope-studio-cost"),
      oldDays = number("scope-other-days"), newDays = number("scope-studio-days");
    if (!count) return $("scope-results").textContent = "Choose at least one requested language version.";
    const lines = [count + " requested language version" + (count === 1 ? "" : "s") + "."];
    if (alternate !== null && studio !== null) {
      const delta = Math.round((alternate - studio) * 100) / 100;
      lines.push((delta >= 0 ? "Potential cost difference: " : "Studio estimate exceeds alternative by: ") + money.format(Math.abs(delta)));
      lines.push("Illustrative average studio budget per version: " + money.format(studio / count));
    } else lines.push("Enter both cost assumptions to compare.");
    if (oldDays !== null && newDays !== null) {
      const delta = oldDays - newDays;
      lines.push(delta >= 0 ? "Potential time difference: " + delta + " days" : "Desired studio timeline exceeds alternative by " + Math.abs(delta) + " days");
    } else lines.push("Enter both timeline assumptions to compare.");
    $("scope-results").textContent = lines.join("\n");
  };
  root.addEventListener("input", calculate);
  root.addEventListener("change", calculate);
  $("scope-generate").addEventListener("click", () => {
    const brand = $("scope-brand").value.trim(), offer = $("scope-offer").value.trim();
    if (!brand || !offer) return feedback.textContent = "Enter a brand and offer to create the storyboard.";
    const draft = "Hook: Introduce " + brand + ".\nStory: Show " + offer + ".\nCTA: Invite the audience to act.";
    if (draft.length > story.maxLength) return feedback.textContent = "Shorten the brand or offer.";
    story.value = draft;
    feedback.textContent = "Storyboard draft created. Edit the beats to match your campaign.";
  });
  $("scope-apply").addEventListener("click", () => {
    const brand = $("scope-brand").value.trim(), langs = languages(), audience = $("scope-audience").value.trim(),
      studio = number("scope-studio-cost"), days = number("scope-studio-days");
    if (!brand || !langs.length) return feedback.textContent = "Enter a project name and choose at least one language.";
    if ($("scope-studio-cost").value !== "" && studio === null || $("scope-studio-days").value !== "" && days === null) {
      return feedback.textContent = "Correct the studio budget or timeline before applying.";
    }
    const combined = [audience && "Audience: " + audience, story.value.trim()].filter(Boolean).join("\n");
    if (combined.length > $("brief-audience").maxLength) return feedback.textContent = "Shorten the storyboard or audience before applying.";
    const fields = {
      "brief-project":brand,"brief-industry":industry.value,"brief-package":service.value,
      "brief-audience":combined,"brief-region":"Requested versions: " + langs.join(", "),
      "brief-budget": [studio !== null && money.format(studio) + " planning estimate",days !== null && days + " desired days"].filter(Boolean).join("; ")
    };
    for (const [id,value] of Object.entries(fields)) { $(id).value = value; $(id).dispatchEvent(new Event("input",{bubbles:true})); }
    $("brief-builder").open = true;
    $("brief-builder").scrollIntoView({block:"start"});
    $("brief-project").focus({preventScroll:true});
    feedback.textContent = "Scope applied. Review the editable brief; nothing was sent.";
  });
  root.hidden = false;
  calculate();
})();
