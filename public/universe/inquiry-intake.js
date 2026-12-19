(async () => {
const host=document.querySelector('[data-inquiry-kind]');
if(!host)return;
const {supportsOnlineInquiry,inquiryEndpoint,capability,inquiryResult}=await import('/config/partnership-intake.js');
if(!supportsOnlineInquiry(host.dataset.inquiryKind))return;
const lang={
en:['Online inquiry','Business email','Organization or professional name','Country code (two letters, e.g. US)','Request details (15–750 characters, no links or sensitive information)','I am an adult professional representative.','I agree to processing for review of this request.','Privacy','Send for review','Received for review. This is not an agreement, booking or confirmation of availability.','Not sent. Check the fields or use the email option.'],
es:['Consulta en línea','Correo profesional','Organización o nombre profesional','Código de país (dos letras, p. ej. US)','Detalles (15–750 caracteres, sin enlaces ni información sensible)','Soy representante profesional mayor de edad.','Acepto el tratamiento para revisar la solicitud.','Privacidad','Enviar para revisión','Recibido para revisión. No implica acuerdo, reserva ni disponibilidad.','No se envió. Revisa los campos o usa el correo.'],
pt:['Consulta on-line','E-mail profissional','Organização ou nome profissional','Código do país (duas letras, ex. US)','Detalhes (15–750 caracteres, sem links nem dados sensíveis)','Sou representante profissional maior de idade.','Concordo com o tratamento para análise da solicitação.','Privacidade','Enviar para análise','Recebido para análise. Não implica acordo, reserva ou disponibilidade.','Não enviado. Confira os campos ou use o e-mail.'],
fr:['Demande en ligne','Courriel professionnel','Organisation ou nom professionnel','Code pays (deux lettres, p. ex. US)','Détails (15 à 750 caractères, sans lien ni donnée sensible)','Je représente une activité professionnelle et je suis majeur.','Je consens au traitement de cette demande pour examen.','Confidentialité','Envoyer pour examen','Reçu pour examen. Aucun accord, réservation ou disponibilité n’est confirmé.','Non envoyé. Vérifiez les champs ou utilisez le courriel.'],
ar:['استفسار عبر الإنترنت','البريد الإلكتروني المهني','المؤسسة أو الاسم المهني','رمز البلد (حرفان مثل US)','التفاصيل (15–750 حرفًا، دون روابط أو معلومات حساسة)','أنا ممثل مهني بالغ.','أوافق على معالجة البيانات لمراجعة هذا الطلب.','الخصوصية','إرسال للمراجعة','تم الاستلام للمراجعة فقط. لا يُعد ذلك اتفاقًا أو حجزًا أو تأكيدًا للتوفر.','لم يُرسل. تحقّق من الحقول أو استخدم البريد الإلكتروني.'],
hi:['ऑनलाइन पूछताछ','व्यावसायिक ईमेल','संस्था या पेशेवर नाम','देश कोड (दो अक्षर, जैसे US)','विवरण (15–750 अक्षर, लिंक या संवेदनशील जानकारी नहीं)','मैं एक वयस्क पेशेवर प्रतिनिधि हूँ।','मैं इस अनुरोध की समीक्षा के लिए डेटा के उपयोग से सहमत हूँ।','गोपनीयता','समीक्षा के लिए भेजें','समीक्षा के लिए प्राप्त हुआ। यह समझौता, बुकिंग या उपलब्धता की पुष्टि नहीं है।','नहीं भेजा गया। फ़ील्ड जाँचें या ईमेल विकल्प अपनाएँ।']
};
const acknowledgmentText={
 en:'Optional: email me one acknowledgment of this inquiry. No updates or marketing.',
 es:'Opcional: envíenme por correo un único acuse de recibo. Sin novedades ni publicidad.',
 pt:'Opcional: enviem um único aviso de recebimento por e-mail. Sem novidades nem publicidade.',
 fr:'Facultatif : envoyez-moi un seul accusé de réception par courriel. Aucun suivi ni message publicitaire.',
 ar:'اختياري: أرسلوا إليّ رسالة بريد إلكتروني واحدة للإقرار باستلام هذا الاستفسار، دون تحديثات أو تسويق.',
 hi:'वैकल्पिक: इस पूछताछ की प्राप्ति की सूचना एक बार ईमेल से भेजें। कोई अपडेट या प्रचार नहीं।'
};
const names={en:'English',es:'Español',pt:'Português',fr:'Français',ar:'العربية',hi:'हिन्दी'};
function el(tag,parent,txt){const x=document.createElement(tag);if(txt)x.textContent=txt;parent.append(x);return x;}
async function init(){
 const res=await fetch(inquiryEndpoint,{cache:'no-store',credentials:'same-origin'});
 if(!res.ok)return;
 const availability=capability(res.status,await res.json());
 if(availability.status!=='available')return;
 const chooser=el('label',host,'Language / Idioma / Langue / اللغة / भाषा ');
 const select=el('select',chooser);
 for(const key of Object.keys(names)){const o=el('option',select,names[key]);o.value=key;o.lang=key;}
 const panel=el('div',host);
 let sending=false;
 function render(){
  const key=select.value, t=lang[key];panel.lang=key;panel.dir=key==='ar'?'rtl':'ltr';
  const forms=panel.firstElementChild;
  if(!forms){el('h2',panel);const f=el('form',panel);const labels=[];
   const input=(type,name)=>{const p=el('p',f);const lbl=el('label',p);const title=el('span',lbl);const x=el(type==='textarea'?'textarea':'input',lbl);if(type!=='textarea') x.type=type;x.name=name;x.required=true;labels.push(title);return x;};
   const email=input('email','email');email.maxLength=254;email.autocomplete='email';
   const organization=input('text','organization');organization.maxLength=120;organization.autocomplete='organization';
   const country=input('text','country');country.pattern='[A-Za-z]{2}';country.maxLength=2;country.autocomplete='country';country.dir='ltr';
   const details=input('textarea','details');details.minLength=15;details.maxLength=750;details.rows=4;
   const adult=input('checkbox','adultRepresentative');const consent=input('checkbox','consent');
   let receipt=null, receiptLabel=null;
   if(availability.acknowledgment===true){const label=el('label',el('p',f));receipt=el('input',label);receipt.type='checkbox';receipt.autocomplete='off';receiptLabel=el('span',label);}
   const privacy=el('a',el('p',f));privacy.href='/legal/privacy';
   const button=el('button',f);button.type='submit';const status=el('p',f);status.setAttribute('role','status');
   const copy=()=>{const a=lang[select.value];panel.firstElementChild.textContent=a[0];labels.forEach((s,i)=>s.textContent=a[i+1]+' ');if(receiptLabel)receiptLabel.textContent=' '+acknowledgmentText[select.value];privacy.textContent=a[7];button.textContent=a[8];if(status.dataset.index)status.textContent=a[Number(status.dataset.index)];};
   select.addEventListener('change',()=>{panel.lang=select.value;panel.dir=select.value==='ar'?'rtl':'ltr';if(receipt)receipt.checked=false;copy();});copy();
   f.addEventListener('submit',async e=>{e.preventDefault();if(sending || !f.reportValidity())return;
    const v=details.value.replace(/\s+/g,' ').trim();let index=10;
    const fields={kind:host.dataset.inquiryKind,email:email.value.trim(),organization:organization.value.trim(),country:country.value.trim().toUpperCase(),details:v,adultRepresentative:adult.checked,consent:consent.checked,website:''};
    if(receipt?.checked){fields.acknowledgmentRequested=true;fields.acknowledgmentLocale=select.value;}
    let outcome='unconfirmed';
    sending=true;button.disabled=true;status.textContent='';delete status.dataset.index;
    status.dataset.state='sending';
    try{const reply=await fetch(inquiryEndpoint,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(fields)});
     outcome=inquiryResult(reply.status,await reply.json().catch(()=>null));
     if(outcome==='received'){index=9;f.reset();}
     if(outcome==='acknowledgment-unavailable'&&receipt){receipt.checked=false;receipt.disabled=true;}
     if(outcome==='unavailable'){f.querySelectorAll('input,textarea,button').forEach(x=>{x.disabled=true;});}
    }catch{}finally{sending=false;if(!email.disabled)button.disabled=false;status.dataset.state=outcome;status.dataset.index=String(index);copy();}
   });
  }
 }
 render();host.hidden=false;
}
init().catch(()=>{});
})().catch(()=>{});
