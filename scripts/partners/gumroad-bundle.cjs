'use strict';

// Owner approved these exact, product-scoped public links after a no-charge
// delivery test. This does not certify a bank payout, activate other affiliate
// offers, or identify this buyer library with the separate Stripe Vault.
const release = Object.freeze({
  ownerAuthorized: true,
  digitalRightsConfirmed: true,
  publishedProductConfirmed: true,
  ownerDeliveryTestPassed: true,
  productSpecificApplicationConfirmed: true,
  product: 'https://litgnosis.gumroad.com/l/xwxgsz',
  application: 'https://litgnosis.gumroad.com/affiliates',
  priceUsd: 19,
  commission: 50,
});
function safeRelease(v = release) {
  if (v.ownerAuthorized !== true || v.digitalRightsConfirmed !== true ||
      v.publishedProductConfirmed !== true || v.ownerDeliveryTestPassed !== true ||
      v.product !== 'https://litgnosis.gumroad.com/l/xwxgsz' || v.priceUsd !== 19) return null;
  return {
    product: v.product,
    application: v.productSpecificApplicationConfirmed === true &&
      v.application === 'https://litgnosis.gumroad.com/affiliates' && v.commission === 50
      ? v.application : null
  };
}

const offerCopy = {
  en: ['Lit Gnosis Sovereign Foundations – Digital Edition', 'Two Lit Gnosis e-books and a printable 30-Day Mastery Tracker PDF are included. Access these downloads in your Gumroad buyer library. No Book III e-book, audiobook, physical product, subscription, or Transformation Vault access is included.', 'Buy on Gumroad · US$19', 'Adult creators can apply to earn 50% commission on eligible sales attributed to them for this bundle only. Application review and Gumroad terms apply. Applying does not guarantee approval, earnings, or payment. No review is required, and review copies are separate.', 'Apply on Gumroad'],
  es: ['Lit Gnosis Sovereign Foundations – Digital Edition', 'Incluye dos libros digitales de Lit Gnosis y el diario PDF imprimible de seguimiento de 30 días. Accede a las descargas en tu biblioteca de Gumroad. No incluye el libro III digital, audiolibros, productos físicos, suscripciones ni acceso a Transformation Vault.', 'Comprar en Gumroad · 19 USD', 'Los creadores adultos pueden solicitar una comisión del 50 % por las ventas elegibles que se les atribuyan de este paquete únicamente. La solicitud se revisa y se aplican las condiciones de Gumroad. La solicitud no garantiza aprobación, ganancias ni pagos. No se exige una reseña y los ejemplares de reseña van por separado.', 'Solicitar la afiliación en Gumroad'],
  pt: ['Lit Gnosis Sovereign Foundations – Digital Edition', 'Inclui dois e-books da Lit Gnosis e um diário de acompanhamento de 30 dias em PDF para imprimir. Acesse os downloads na sua biblioteca da Gumroad. Não inclui o e-book do Livro III, audiolivros, produtos físicos, assinaturas nem acesso ao Transformation Vault.', 'Comprar na Gumroad · US$ 19', 'Criadores adultos podem solicitar uma comissão de 50% sobre as vendas elegíveis atribuídas a eles somente deste pacote. A solicitação passa por análise e segue os termos da Gumroad. A inscrição não garante aprovação, ganhos nem pagamento. Nenhuma resenha é exigida e os exemplares para resenha são separados.', 'Solicitar na Gumroad'],
  fr: ['Lit Gnosis Sovereign Foundations – Digital Edition', 'Comprend deux livres numériques Lit Gnosis et un carnet PDF de suivi de 30 jours à imprimer. Accédez aux téléchargements dans votre bibliothèque Gumroad. Le livre III numérique, les livres audio, les produits physiques, les abonnements et l’accès à Transformation Vault ne sont pas inclus.', 'Acheter sur Gumroad · 19 USD', 'Les créateurs majeurs peuvent demander à recevoir une commission de 50 % sur les ventes éligibles qui leur sont attribuées pour ce coffret uniquement. La demande est examinée et les conditions de Gumroad s’appliquent. Elle ne garantit ni l’acceptation, ni un revenu, ni un paiement. Aucune critique n’est requise et les exemplaires de presse sont indépendants.', 'Déposer une demande sur Gumroad'],
  hi: ['Lit Gnosis Sovereign Foundations – Digital Edition', 'इसमें Lit Gnosis की दो ई-पुस्तकें और 30 दिनों का प्रिंट करने योग्य प्रगति ट्रैकर PDF शामिल हैं। डाउनलोड अपनी Gumroad लाइब्रेरी में पाएं। इसमें पुस्तक III की ई-पुस्तक, ऑडियोबुक, भौतिक उत्पाद, सदस्यता या Transformation Vault का प्रवेश शामिल नहीं है।', 'Gumroad पर खरीदें · 19 अमेरिकी डॉलर', 'वयस्क क्रिएटर केवल इस बंडल की उन योग्य बिक्री पर 50% कमीशन के लिए आवेदन कर सकते हैं जिनका श्रेय उन्हें मिलता है। आवेदन की समीक्षा और Gumroad की शर्तें लागू हैं। आवेदन से मंज़ूरी, कमाई या भुगतान की गारंटी नहीं मिलती। समीक्षा ज़रूरी नहीं है और समीक्षा प्रतियाँ अलग हैं।', 'Gumroad पर आवेदन करें'],
  ja: ['Lit Gnosis Sovereign Foundations – Digital Edition', 'Lit Gnosisの電子書籍2冊と印刷用の30日間トラッカーPDFが含まれます。Gumroadの購入者ライブラリからダウンロードできます。第3巻の電子書籍、オーディオブック、物理商品、サブスクリプション、Transformation Vaultへのアクセスは含まれません。', 'Gumroadで購入 · 19米ドル', '成人のクリエイターは、このバンドルに限り、自身の紹介に紐づく対象売上の50％の手数料を受け取るプログラムに応募できます。応募は審査され、Gumroadの規約が適用されます。応募しても承認、収益、支払いは保証されません。レビューは不要で、レビュー用見本とは別の制度です。', 'Gumroadで応募する'],
};
const esc = v => v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function bundleCard(lang='en', cls='card') {
  const v=safeRelease();
  if (!v) return '';
  const [title,details,buy] = offerCopy[lang].map(esc);
  const ebooks=['Where Illusions End and Illumination Begins','Nice Gets Played, Lit Gets Respected'];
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
