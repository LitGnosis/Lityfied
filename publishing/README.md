# Build and release
From repository root:
    python3 -m pip install -r publishing/requirements.txt
    python3 publishing/build_book_assets.py
    python3 publishing/build_book_assets.py --build-sample --include-qr
    python3 publishing/build_book_assets.py --input publishing/manuscripts/my-book.md --title "Exact title" --author "Joey Sosa" --include-qr

QR assets: 6×9-inch black/white SVG and 1800×2700 PNG (300 DPI). Install free Pandoc for HTML or complex Markdown. Built-in compiler handles simple text only. EPUB/print HTML are intermediates, not guaranteed approved files; validate with EPUBCheck, retailer previewers and final proof. Print HTML requires PDF export, exact trim/gutter and final preflight. Keep confidential manuscripts outside the public repository unless approved.

Public reader QR awards 75 device-local entertainment XP, not proof of purchase or secure entitlement. Tracker is local and printable. No new payment/membership backend is enabled. Purchase bonuses require authenticated, signed receipt fulfillment and server-side deduplication.

Set exact title-specific listing URLs in public/config/live-endpoints.js after verification. Do not enable generic retailer pages. Graphic novel remains in development until preorder and delivery date are confirmed.
