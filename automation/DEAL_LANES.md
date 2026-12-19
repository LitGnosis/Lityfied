# Deal discovery lanes
This extends the existing 11:00/23:00 America/Chicago discovery job with F–I:
publishing advances, brand endorsements, audiovisual co-production and trade buying.
It preserves existing A–E and the existing schedule. These sources support discovery
or routing, not confirmed availability, eligibility or buyer intent.

Each new source points to a first-party program, office or submission page. Routes
in these four lanes are manual-only (even where the official instructions give an
email). The private digest and CSV store the draft and source, not a guessed
recipient or an auto-sendable .eml. Verify rights, geography, local partner
requirements, deadlines, prior correspondence, and compliance before review.
Don't substitute a general inbox for stated submission instructions.

```sh
python3 automation/global_lead_engine.py --self-test
python3 automation/global_lead_engine.py --summary-only
python3 automation/global_lead_engine.py --dry-run --data-dir "$HOME/.local/state/lityfied-leads"
```

Public GitHub Actions retain aggregate counts only. The existing private runner
must use a checkout containing this commit and a mode-0700 state directory
outside every Git checkout. Do not copy CSV, markdown digests, outbox, opt-outs
or external contact data into the repository or deployment. Don't create a
second schedule. No email is sent by this engine.

