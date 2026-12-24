# Creator offering boundaries
This release retires public code-generated music composition and dormant hosted
storyboard recovery controls. The previous composer source and feature-specific
tests remain recoverable in Git history at parent commit
`c2b0968b4dc3ea534728439e8b4e94601b21073d`. They are replaced in the current
product by nine checks for deliberate retirement, absence of the public module,
intact authorized-audio editing, manual model setup, local project controls,
and accurate published descriptions. The browser acceptance test now verifies
actual absence (including an HTTP 404 for the retired composer) rather than
generating or playing music. This is an intentional feature removal, not a test
skip or a claim that music generation works. Audio import, editing, mixing,
mastering and authorized-media exports remain unchanged.

The existing four Creator entry paths were audited against the public production
routes and real local browser tools:
- `/watch/studio`: private tab-local channel planning, imported reference files,
  reorder, JSON review packet; no public channel hosting or publication.
- `/watch/studio/create`: browser-local illustrated scene editing, optional
  authorized local artwork and audio, 60-second real-time video recording,
  project/caption exports; device voice preview is not included in video
  recordings. No hosted automatic video or cloud storage.
- `/creator-lab`: directs visitors to manual planning, composition and editing
  workspaces; no automatic posting, music synthesis, or feature-length rendering.
- `/creator-lab/editor`: local short-duration multi-track editing, media relink,
  reviewed captions and authorized separate audio; source video clips are muted
  until their soundtrack is explicitly imported. Actual browser support
  determines export container.

Local English AI model tools in `/ai-studio` still require manual selection
and integrity verification of exact files; no ready-to-use hosted model or
automatic model installation is promised. No new speech or music generation
was added, and no Stripe, customer account or family-route changes were made.

Browser proof: `python tests/jingle-browser.py` verifies desktop/mobile
retirement, module 404, local audio controls and unloaded model gate, and local
storyboard creation with no hosted/network mutation. Existing creator channel,
animation studio and Cut browser smoke tests have separately passed real
import/export and playable export checks. Public route HTTP status is not proof
of end-to-end hosted capability.
