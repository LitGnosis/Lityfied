# Lit Gnosis white-label fulfillment

Verified against provider instructions on December 19, 2026. This repository contains artwork and operating instructions, not an activated fulfillment integration, account connection, or promise of custom packaging. Prices, order routing, and approved sellers of record must be verified in the actual accounts.

## Pick the right document

- [Branded thank-you insert](assets/lit_gnosis_packing_slip.html): open this file from a local checkout with its existing `public/assets/brand/` PNG files. Print at 100%, 4 × 6 inches, no margins, background graphics on, headers/footers off. Export PNG at 300 ppi (1200 × 1800). The QR opens the [free 30-day reflection tracker](https://litgnosis.com/inner-circle.html). It does not redeem Passport XP. The card contains no order-specific information.
- [Manual packing slip](assets/lit_gnosis_order_slip.html): separate monochrome 4 × 6-inch shop-floor template. For a manual shipment only, put the real order reference, address, dispatched line items and approved merchant return address on a private copy. Never add buyer information to this repository or send the blank template as an invoice. Use the provider-native packing slip for automated orders; use the thank-you insert as an optional separate piece only when supported.
- Neither template is a label, tax invoice, paid receipt, customs form or shipping confirmation. An international parcel may display legally required exporter, manufacturer and customs information. White-label packaging does not guarantee those details are absent.

## Lulu Direct — use the built-in packing slip for books

1. Map the exact approved print files and Lulu print SKU for each edition. Use existing live listings as fallback until production fulfillment is verified. The collector's edition/workbook requires its own confirmed Lulu product, files and landed-cost quote; items in a mixed bundle need a fulfilled line-item mapping and independently verified digital delivery.
2. In **My Stores → [store] → Store Settings → Packing Slip → Update Packing Slip**, choose the approved return address and enter a short founder thank-you message. For Lulu's logo field, prepare a vendor-specific PNG at **1.75 × 1.5 inches, minimum 200 dpi** with a white background, not a transparent PNG that can disappear in conversion. Lulu converts it to black and white. Preview it. Lulu generates the slip from live order data; the 4 × 6 postcard is **not** the input to this screen.
3. For a headless shop, use the [Lulu Print API sandbox](https://developers.lulu.com/) through existing server infrastructure to verify job creation, status/webhooks, output files and quote coverage. Confirm with Lulu which customization settings carry over to the account's chosen API/store integration; do not assume a store setting applies to every API job. Orders must not reach live print until there is one verified, paid, eligible order with duplicate-submit protection and sufficient fulfillment funds.

The [Lulu Direct Buy Button](https://help.luludirect.lulu.com/en/support/solutions/articles/64000311603-how-to-create-and-manage-a-lulu-direct-buy-button) is a separate print-only checkout option: it requires separate payment onboarding and does not support bundles, variants or ebooks. It does not replace the unified checkout and headless print job flow above.

Sources: [Lulu Direct Packing Slip FAQ](https://help.luludirect.lulu.com/en/support/solutions/articles/64000270784-packing-slip-faq), [Lulu Direct Order Import](https://help.luludirect.lulu.com/en/support/solutions/articles/64000284492), [Lulu Print API](https://developers.lulu.com/).

## Printful — eligible apparel, not a guaranteed Dallas route

1. Reuse the existing authorized store if present. In catalog/Design Maker choose the exact hoodie/merch SKU, print method, sizes and colors. An inside neck label requires an eligible garment with a tear-away label. Use the native inside-label template and keep the required size, material, origin and care information. Gold artwork is not proof of a foil print method; buy/sell no foil upgrade unless the exact variant and finish are verified.
2. Under **Dashboard → Settings → Store settings → Branding**, choose the store. Upload Printful's black-and-white logo variant for its native packing slip; set the support contact and short message. Check partner fulfillment exceptions.
3. The 4 × 6 postcard can be proposed as a *physical pack-in*, not as the packing-slip file. Under **Warehouse → Branding items**, submit art/specs for approval. Confirm the exact in-house location receiving the inserts, product/destination eligibility, storing/receiving fees, stock and per-order pack-in charges before printing or sending inventory. Printful's [published storage policy](https://help.printful.com/hc/en-us/articles/50265422104337-How-are-storage-fees-charged-for-my-branding-items) lists a USD 25/month minimum if you store branding materials only. Leave it off under the $0 additional-spending constraint. The 4 × 6 card fits Printful's general 6 × 8 × 1 inch envelope if its final stock also meets the weight limit. If the assigned facility exits the supported network or inserts stock out, the order may ship in standard white-label packaging. Custom mailers require separate approval and stocking.
4. Leave physical pack-ins, custom mailers and unsupported routes disabled until a branded sample is separately authorized and checked, including legibility of the QR on the actual card. Do not promise Printful pack-ins for wall art.

Sources: [White-label packaging](https://help.printful.com/hc/en-us/articles/50265222064785-Does-the-packaging-include-any-Printful-branding), [pack-in rules](https://help.printful.com/hc/en-us/articles/50265475398161-Can-I-add-promotional-materials-to-my-orders), [warehouse/facility routing](https://help.printful.com/hc/en-us/articles/50265445686801-Which-fulfillment-center-should-I-send-my-branded-materials-to), [inside labels](https://help.printful.com/hc/en-us/articles/50264082855185-How-do-I-customize-inside-labels), [order API](https://developers.printful.com/docs/).

## Gelato — hold custom inserts unless verified Gelato+ coverage

1. Check the existing account's current plan; do not start or upgrade a subscription. Gelato lists packaging inserts and branded external labels as **Gelato+** features on supported products and routes. The external branded label is not a garment neck label; don't promise either function for an unverified SKU.
2. If eligible on the existing plan, use the store's **Branding** options, choose Packaging Insert, upload the 4 × 6 PNG, and preview the paper/trim rules and current artwork guidelines. Verify that the content and QR are permitted and that the exact product/destination has packaging-branding coverage. Verify real fees before any live order. An insert proof prepared locally is not an approved vendor file.

Sources: [Gelato insert FAQ and size](https://support.gelato.com/en/articles/9630149-faqs-packaging-inserts-and-branded-labels), [coverage](https://support.gelato.com/en/articles/8996243-are-packaging-inserts-and-branded-labels-available-for-all-products-and-regions), [artwork requirements](https://support.gelato.com/en/articles/8996259-are-there-any-content-guidelines-for-packaging-inserts-and-or-branded-labels), [subscription eligibility](https://support.gelato.com/en/articles/8996300-are-packaging-inserts-and-branded-labels-available-with-all-subscription-plans).

## Pictorem — candidate for wall art

Check the exact metal/poster product costs, delivery zone, returns/damage policy, blank vs. custom-logo touchpoints, and what appears on the actual invoice/parcel. Pictorem advertises white-label wall-art fulfillment but its docs do not establish that this postcard can be inserted. Leave the full artwork route unavailable until those choices, SKU and end-to-end order flow are verified. [Pictorem white-label and packaging instructions](https://www.pictorem.com/pro/whitelabel.html).

## Faire — retailer wholesale, not your retail checkout

1. Recover any existing brand account first. If no eligible brand page exists, use Faire's [official brand application process](https://www.faire.com/support/articles/360015479092?section=0); do not present an application as accepted. Confirm wholesale margins including payout timing, commissions, processing, fulfillment and marketplace fees before enabling products. Faire Direct and marketplace orders have different economics.
2. Publish only approved wholesale prices, item SKUs/ISBNs, opening/reorder minimums, routes, and lead times. Place only a verified live Lit Gnosis wholesale storefront URL in the existing `FAIRE_WHOLESALE_URL` configuration. Until then provide a private direct quote / PO request; a request is not an invoice or accepted order.
3. Say **“Faire terms apply; Net 60 for approved retailers, free first-order returns on eligible items.”** Shipping/import costs can still be non-refundable. Don't advertise 55% IngramSpark or “returnable” without checking the exact edition and territory. The bulk calculator is an estimate; tax, freight, customs and commercial terms must be agreed separately. Do not mix proposed apparel SKUs with verified print editions.

Sources: [Faire fees](https://www.faire.com/brands/pricing), [retailer payment eligibility](https://www.faire.com/support/articles/30874207730331), [first-order return conditions](https://www.faire.com/support/articles/360002924031).

## Before go-live

- Confirm on-domain checkout separately from fulfillment, paying close attention to card issuer authentication redirects, wallet/browser availability, signed payment state, merchant support details, and brand/processor disclosures. Do not use an iframe to disguise an existing retailer checkout.
- Verify paid order, duplicate/retry handling, routing by line item, order confirmation, tracking backflow, refund and fulfillment failure behavior, landed costs and merchant working capital. Keep keys and customer shipping details on authorized servers only.
- For white-label claims, verify the actual package, shipping label and pack-in in each permitted route; do not promise all-custom packaging or direct worldwide shipping without proof. Sample purchases, paid features, inventory and live order costs are separate from artwork preparation. None are authorized by this guide.
