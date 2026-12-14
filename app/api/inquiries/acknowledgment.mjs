export const LOCALES = Object.freeze(['en','es','pt','fr','hi','ar']);
const MESSAGES = Object.freeze({
 en: ['Lityfied inquiry received', 'Thank you for contacting Lityfied. Your inquiry was received for review. This acknowledgment does not grant rights, approve an application, confirm a booking, or establish an agreement.'],
 es: ['Consulta recibida por Lityfied', 'Gracias por contactar con Lityfied. Recibimos su consulta para revisión. Este acuse no concede derechos, aprueba solicitudes, confirma reservas ni establece acuerdos.'],
 pt: ['Consulta recebida pela Lityfied', 'Obrigado por entrar em contato com a Lityfied. Sua consulta foi recebida para análise. Esta confirmação não concede direitos, aprova solicitações, confirma reservas nem estabelece acordos.'],
 fr: ['Demande reçue par Lityfied', 'Merci de contacter Lityfied. Votre demande a été reçue pour examen. Cet accusé ne confère aucun droit, ne valide aucune candidature ou réservation et ne constitue aucun accord.'],
 hi: ['Lityfied को आपका अनुरोध प्राप्त हुआ', 'Lityfied से संपर्क करने के लिए धन्यवाद। आपका अनुरोध समीक्षा के लिए प्राप्त हुआ है। यह पुष्टि कोई अधिकार, आवेदन की मंजूरी, बुकिंग या समझौता प्रदान नहीं करती।'],
 ar: ['تم استلام استفسارك لدى Lityfied', 'شكرًا لتواصلك مع Lityfied. تم استلام استفسارك للمراجعة. لا يمنح هذا الإشعار أي حقوق ولا يوافق على طلب أو يؤكد حجزًا أو ينشئ اتفاقًا.']
});
// Explicit confirmation opt-in is independent of consent to store the inquiry.
export function acknowledgmentChoice(input) {
 if (!input || typeof input !== 'object' || Array.isArray(input)) return {valid:false};
 if (input.acknowledgmentConsent === undefined || input.acknowledgmentConsent === false) return {valid:true,requested:false};
 if (input.acknowledgmentConsent !== true || !LOCALES.includes(input.language)) return {valid:false};
 return {valid:true,requested:true,language:input.language};
}
// Only an already validated, durable outbox row may supply recipient/reference.
// This function formats fixed text; it never claims, sends or reads any message.
export function acknowledgmentMessage({recipient,reference,language}) {
 if (typeof recipient !== 'string' || recipient.length > 254 || /[,;<>\"()\\]/.test(recipient) || !/^[^\s@\u0000-\u001f\u007f]+@[^\s@.\u0000-\u001f\u007f]+(?:\.[^\s@.\u0000-\u001f\u007f]+)+$/u.test(recipient) || typeof reference !== 'string' || !/^[a-f0-9]{64}$/.test(reference) || !LOCALES.includes(language)) throw new Error('Invalid acknowledgment row');
 const [subject,body] = MESSAGES[language];
 return Object.freeze({recipient, subject: subject+' ['+reference+']', body: body+'\n\nReference: '+reference+'\n\nLityfied | Lit Gnosis Universe', dedupeKey: 'lityfied-inquiry-ack:'+reference});
}
