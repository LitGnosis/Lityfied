'use strict';

// Owner approved these exact, product-scoped public links after a no-charge
// delivery test. This does not certify a bank payout, activate other affiliate
// offers, or identify this buyer library with the separate Stripe Vault.
const release = Object.freeze({
  payoutCleared: process.env.GUMROAD_PAYOUT_CLEARED === 'true',
  ownerAuthorized: true,
  digitalRightsConfirmed: true,
  publishedProductConfirmed: true,
  ownerDeliveryTestPassed: true,
  productSpecificApplicationConfirmed: true,
  product: 'https://litgnosis.gumroad.com/l/ebgtzj',
  application: 'https://litgnosis.gumroad.com/affiliates',
  priceUsd: 27,
  commission: 50,
});
function safeRelease(v = release) {
  if (v.payoutCleared !== true || v.ownerAuthorized !== true || v.digitalRightsConfirmed !== true ||
      v.publishedProductConfirmed !== true || v.ownerDeliveryTestPassed !== true ||
      v.product !== 'https://litgnosis.gumroad.com/l/ebgtzj' || v.priceUsd !== 27) return null;
  return {
    product: v.product,
    application: v.productSpecificApplicationConfirmed === true &&
      v.application === 'https://litgnosis.gumroad.com/affiliates' && v.commission === 50
      ? v.application : null
  };
}

const offerCopy = {
  en: ['The Complete Sovereign Bundle', 'Three Lit Gnosis e-books and a printable 30-Day Mastery Tracker are included. After purchase, your Gumroad buyer library is your Digital Vault for these downloads. No audiobook is included.', 'Buy on Gumroad · US$27', 'Adult creators can apply to earn 50% commission on eligible sales attributed to them for this bundle only. Application review and Gumroad terms apply. Applying does not guarantee approval, earnings, or payment. No review is required, and review copies are separate.', 'Apply on Gumroad'],
  es: ['The Complete Sovereign Bundle', 'Incluye tres libros digitales de Lit Gnosis y el diario imprimible de seguimiento de 30 días. Tras la compra, tu biblioteca de Gumroad será tu bóveda digital para estas descargas. No incluye audiolibros.', 'Comprar en Gumroad · 27 USD', 'Los creadores adultos pueden solicitar una comisión del 50 % por las ventas elegibles que se les atribuyan de este paquete únicamente. La solicitud se revisa y se aplican las condiciones de Gumroad. La solicitud no garantiza aprobación, ganancias ni pagos. No se exige una reseña y los ejemplares de reseña van por separado.', 'Solicitar la afiliación en Gumroad'],
  pt: ['The Complete Sovereign Bundle', 'Inclui três e-books da Lit Gnosis e um diário imprimível de acompanhamento de 30 dias. Após a compra, sua biblioteca da Gumroad será seu cofre digital para esses downloads. Nenhum audiolivro está incluído.', 'Comprar na Gumroad · US$ 27', 'Criadores adultos podem solicitar uma comissão de 50% sobre as vendas elegíveis atribuídas a eles somente deste pacote. A solicitação passa por análise e segue os termos da Gumroad. A inscrição não garante aprovação, ganhos nem pagamento. Nenhuma resenha é exigida e os exemplares para resenha são separados.', 'Solicitar na Gumroad'],
  fr: ['The Complete Sovereign Bundle', 'Comprend trois livres numériques Lit Gnosis et un carnet de suivi de 30 jours à imprimer. Après l’achat, votre bibliothèque Gumroad sert de coffre numérique pour ces téléchargements. Aucun livre audio n’est inclus.', 'Acheter sur Gumroad · 27 USD', 'Les créateurs majeurs peuvent demander à recevoir une commission de 50 % sur les ventes éligibles qui leur sont attribuées pour ce coffret uniquement. La demande est examinée et les conditions de Gumroad s’appliquent. Elle ne garantit ni l’acceptation, ni un revenu, ni un paiement. Aucune critique n’est requise et les exemplaires de presse sont indépendants.', 'Déposer une demande sur Gumroad'],
  hi: ['The Complete Sovereign Bundle', 'इसमें Lit Gnosis की तीन ई-पुस्तकें और 30 दिनों का प्रिंट करने योग्य प्रगति ट्रैकर शामिल हैं। खरीदने के बाद आपकी Gumroad लाइब्रेरी इन डाउनलोड का डिजिटल वॉल्ट है। इसमें ऑडियोबुक नहीं है।', 'Gumroad पर खरीदें · 27 अमेरिकी डॉलर', 'वयस्क क्रिएटर केवल इस बंडल की उन योग्य बिक्री पर 50% कमीशन के लिए आवेदन कर सकते हैं जिनका श्रेय उन्हें मिलता है। आवेदन की समीक्षा और Gumroad की शर्तें लागू हैं। आवेदन से मंज़ूरी, कमाई या भुगतान की गारंटी नहीं मिलती। समीक्षा ज़रूरी नहीं है और समीक्षा प्रतियाँ अलग हैं।', 'Gumroad पर आवेदन करें'],
  ja: ['The Complete Sovereign Bundle', 'Lit Gnosisの電子書籍3冊と印刷用の30日間トラッカーが含まれています。購入後はGumroadの購入者ライブラリが、このダウンロードのデジタル保管庫になります。オーディオブックは含まれません。', 'Gumroadで購入 · 27米ドル', '成人のクリエイターは、このバンドルに限り、自身の紹介に紐づく対象売上の50％の手数料を受け取るプログラムに応募できます。応募は審査され、Gumroadの規約が適用されます。応募しても承認、収益、支払いは保証されません。レビューは不要で、レビュー用見本とは別の制度です。', 'Gumroadで応募する'],
};
const esc = v => v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function bundleCard(lang='en', cls='card') {
  const v=safeRelease();
  if (!v) return '';
  const [title,details,buy] = offerCopy[lang].map(esc);
  const ebooks=['Where Illusions End and Illumination Begins','Nice Gets Played, Lit Gets Respected','Why Being Poor Is Expensive'];
  const list=ebooks.map(e=>`<li lang="en">${esc(e)}</li>`).join('');
  return `<section class="${cls}" id="sovereign-digital-bundle" aria-labelledby="sovereign-bundle-title"><h2 id="sovereign-bundle-title">${title}</h2><p>${details}</p><ul>${list}</ul><p><a class="cta" href="${v.product}" id="sovereign-bundle-buy">${buy}</a></p></section>`;
}
function affiliateCard(lang, labels) {
  const v=safeRelease();
  if (!v?.application) return null;
  const [,,,terms,apply] = offerCopy[lang].map(esc);
  return `<section class="card"><h2>${labels.heading}</h2><p id="affiliate-status">${terms}</p><p><a class="cta" href="${v.application}" id="affiliate-application" aria-describedby="affiliate-status">${apply}</a></p></section>`;
}
function withBuyerPromo(html, marker, cls) {
  const begin='<!-- sovereign-bundle:begin -->', end='<!-- sovereign-bundle:end -->';
  const card=bundleCard('en',cls);
  const old=html.indexOf(begin);
  if (old>=0) {
    const tail=html.indexOf(end,old);
    if(tail<0) throw Error('Incomplete Sovereign Bundle section');
    return html.slice(0,old)+(card?begin+card+end:'')+html.slice(tail+end.length);
  }
  if(!card) return html;
  if(!marker.test(html)) throw Error('Sovereign Bundle insertion landmark missing');
  return html.replace(marker, m=>begin+card+end+'\n'+m);
}
module.exports = {release,safeRelease,bundleCard,affiliateCard,withBuyerPromo};
