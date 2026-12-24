// Current cinematic homepage labels and editorial descriptions.
// Film titles are kept in their original language; only interface and synopsis copy is translated.
// This data is used by the adult homepage renderer, never by Lil Lit.
export const streamKeys = [
  "skip","studio","watch","listen","play","languages","universe","start","keyArt",
  "flagship","animatedShort","loreShort","borrowedSynopsis","vesperaSynopsis","watchEpisode","watchShort",
  "library","podcast","partnersCreators","madeBy","previewBody","businessLink","reelOpen","reelScope",
  "roadmap","creatorLab","explore","founder","policies","primaryNav","localeNav","resourceNav","homeLabel","reelLabel"
] as const;
type StreamKey = typeof streamKeys[number];
const rows = {
  en: ["Skip to content","INDEPENDENT STUDIO","Watch","Listen","Play","Languages","THE LIT GNOSIS UNIVERSE","Start watching","Featured illustrated key art:",
    "01 · FLAGSHIP · 3:44","02 · ANIMATED SHORT · 0:34","03 · LORE SHORT · 1:00",
    "In Vesper Span, a door opens for a memory. A traveler must decide whether to give away a song before crossing.","Vespera hears two voices at the gate and learns which one needs a light rather than a promise.","Watch episode","Watch short",
    "Explore the entire streaming library","Listen to the podcast","FOR PARTNERS & CREATORS","Made by Lityfied Studio.","Discover our released work, playable games and independent production capabilities.","Explore business partnerships","Open studio showreel MP4","35 seconds · Released work and playable game footage.",
    "Roadmap & news","Creator Lab","Explore all","Founder","Policies","Main navigation","Home languages","Studio resources","Lityfied homepage","Lityfied Studio finished-work showreel"],
  es: ["Saltar al contenido","ESTUDIO INDEPENDIENTE","Ver","Escuchar","Jugar","Idiomas","EL UNIVERSO LIT GNOSIS","Empezar a ver","Ilustración promocional destacada:",
    "01 · PRODUCCIÓN DESTACADA · 3:44","02 · CORTO ANIMADO · 0:34","03 · CORTO DEL UNIVERSO · 1:00",
    "En Vesper Span, una puerta se abre a cambio de un recuerdo. Un viajero debe decidir si entrega una canción para cruzar.","Vespera oye dos voces ante la puerta y descubre cuál necesita una luz en lugar de una promesa.","Ver episodio","Ver corto",
    "Explorar todo el catálogo de video","Escuchar el pódcast","PARA SOCIOS Y CREADORES","Creado por Lityfied Studio.","Descubre nuestras obras publicadas, juegos disponibles y capacidades de producción independiente.","Explorar alianzas comerciales","Abrir la muestra del estudio (MP4)","35 segundos · Obras publicadas y escenas de juegos disponibles.",
    "Hoja de ruta y noticias","Laboratorio de creadores","Explorar todo","Fundador","Políticas","Navegación principal","Idiomas de la página de inicio","Recursos del estudio","Inicio de Lityfied","Muestra de obras terminadas de Lityfied Studio"],
  pt: ["Pular para o conteúdo","ESTÚDIO INDEPENDENTE","Assistir","Ouvir","Jogar","Idiomas","O UNIVERSO LIT GNOSIS","Começar a assistir","Arte promocional ilustrada em destaque:",
    "01 · PRODUÇÃO EM DESTAQUE · 3:44","02 · CURTA ANIMADO · 0:34","03 · CURTA DO UNIVERSO · 1:00",
    "Em Vesper Span, uma porta se abre em troca de uma lembrança. Um viajante precisa decidir se entregará uma canção para atravessá-la.","Vespera ouve duas vozes no portão e descobre qual delas precisa de uma luz, não de uma promessa.","Assistir ao episódio","Assistir ao curta",
    "Explorar todo o catálogo de vídeos","Ouvir o podcast","PARA PARCEIROS E CRIADORES","Produzido pela Lityfied Studio.","Conheça nossas obras lançadas, jogos disponíveis e capacidade de produção independente.","Explorar parcerias comerciais","Abrir a mostra do estúdio (MP4)","35 segundos · Obras lançadas e cenas de jogos disponíveis.",
    "Roteiro e notícias","Laboratório de criadores","Explorar tudo","Fundador","Políticas","Navegação principal","Idiomas da página inicial","Recursos do estúdio","Página inicial da Lityfied","Mostra de obras concluídas da Lityfied Studio"],
  fr: ["Aller au contenu","STUDIO INDÉPENDANT","Regarder","Écouter","Jouer","Langues","L’UNIVERS LIT GNOSIS","Commencer à regarder","Illustration promotionnelle à la une :",
    "01 · PRODUCTION PHARE · 3:44","02 · COURT MÉTRAGE ANIMÉ · 0:34","03 · COURT MÉTRAGE DE L’UNIVERS · 1:00",
    "À Vesper Span, une porte s’ouvre en échange d’un souvenir. Un voyageur doit décider s’il renonce à une chanson pour la franchir.","Vespera entend deux voix devant la porte et comprend laquelle a besoin d’une lumière plutôt que d’une promesse.","Voir l’épisode","Voir le court métrage",
    "Explorer tout le catalogue vidéo","Écouter le podcast","POUR LES PARTENAIRES ET CRÉATEURS","Une création de Lityfied Studio.","Découvrez nos œuvres publiées, nos jeux disponibles et nos capacités de production indépendante.","Explorer les partenariats commerciaux","Ouvrir la bande démo (MP4)","35 secondes · Œuvres publiées et extraits de jeux disponibles.",
    "Feuille de route et actualités","Laboratoire des créateurs","Tout explorer","Fondateur","Politiques","Navigation principale","Langues de la page d’accueil","Ressources du studio","Accueil Lityfied","Bande démo des œuvres achevées de Lityfied Studio"],
  hi: ["मुख्य सामग्री पर जाएँ","स्वतंत्र स्टूडियो","देखें","सुनें","खेलें","भाषाएँ","LIT GNOSIS का कथा-जगत","देखना शुरू करें","चुनिंदा प्रचार चित्र:",
    "01 · प्रमुख प्रस्तुति · 3:44","02 · एनिमेटेड लघु फ़िल्म · 0:34","03 · कथा-जगत की लघु फ़िल्म · 1:00",
    "वेस्पर स्पैन में एक याद के बदले दरवाज़ा खुलता है। एक यात्री को तय करना है कि पार जाने के लिए वह अपना गीत देगा या नहीं।","वेस्पेरा फाटक पर दो आवाज़ें सुनती है और समझती है कि किसे वादे की नहीं, रोशनी की ज़रूरत है।","एपिसोड देखें","लघु फ़िल्म देखें",
    "पूरा स्ट्रीमिंग कैटलॉग देखें","पॉडकास्ट सुनें","साझेदारों और रचनाकारों के लिए","Lityfied Studio की प्रस्तुति।","हमारी प्रकाशित प्रस्तुतियाँ, खेलने योग्य गेम और स्वतंत्र निर्माण क्षमताएँ देखें।","व्यावसायिक साझेदारियाँ देखें","स्टूडियो शोरेल खोलें (MP4)","35 सेकंड · प्रकाशित प्रस्तुतियाँ और खेलने योग्य गेम की झलकियाँ।",
    "योजना और समाचार","क्रिएटर लैब","सब देखें","संस्थापक","नीतियाँ","मुख्य नेविगेशन","मुखपृष्ठ की भाषाएँ","स्टूडियो संसाधन","Lityfied का मुखपृष्ठ","Lityfied Studio के पूर्ण कार्यों का शोरेल"],
  ja: ["本文へ移動","独立系スタジオ","観る","聴く","遊ぶ","言語","LIT GNOSISの世界","視聴を始める","注目の宣伝用イラスト：",
    "01 · 代表作 · 3:44","02 · アニメーション短編 · 0:34","03 · 世界観を描く短編 · 1:00",
    "ヴェスパー・スパンでは、記憶と引き換えに扉が開く。旅人は、通り抜けるために歌を手放すかどうかを決めなければならない。","ヴェスペラは門で二つの声を聞き、約束ではなく明かりを必要としている声がどちらかを知る。","エピソードを観る","短編を観る",
    "配信作品をすべて見る","ポッドキャストを聴く","パートナー・クリエイターの皆さまへ","Lityfied Studioの制作作品。","公開作品、遊べるゲーム、独立系スタジオの制作力をご紹介します。","ビジネス提携を探る","スタジオのショーリールを開く（MP4）","35秒 · 公開作品とプレイ可能なゲームの映像。",
    "今後の計画・ニュース","クリエイターラボ","すべて見る","創設者","ポリシー","メインナビゲーション","ホームページの言語","スタジオのリソース","Lityfiedホームページ","Lityfied Studioの完成作品ショーリール"],
  ar: ["انتقل إلى المحتوى","استوديو مستقل","شاهد","استمع","العب","اللغات","عالم LIT GNOSIS","ابدأ المشاهدة","رسم ترويجي مميز:",
    "01 · العمل الرئيسي · 3:44","02 · فيلم رسوم متحركة قصير · 0:34","03 · فيلم قصير من العالم القصصي · 1:00",
    "في فيسبر سبان، ينفتح باب مقابل ذكرى. على مسافر أن يقرر ما إذا كان سيتخلى عن أغنية ليعبره.","تسمع فيسبيرا صوتين عند البوابة وتكتشف أيهما يحتاج إلى ضوء بدلاً من وعد.","شاهد الحلقة","شاهد الفيلم القصير",
    "استكشف مكتبة المشاهدة الكاملة","استمع إلى البودكاست","للشركاء والمبدعين","من إنتاج Lityfied Studio.","اكتشف أعمالنا المنشورة وألعابنا المتاحة وإمكانات الإنتاج المستقل.","استكشف الشراكات التجارية","افتح عرض أعمال الاستوديو (MP4)","35 ثانية · أعمال منشورة ولقطات من ألعاب متاحة.",
    "خريطة الطريق والأخبار","مختبر المبدعين","استكشف الكل","المؤسس","السياسات","التنقل الرئيسي","لغات الصفحة الرئيسية","موارد الاستوديو","الصفحة الرئيسية لـ Lityfied","عرض الأعمال المكتملة من Lityfied Studio"],
  de: ["Zum Inhalt springen","UNABHÄNGIGES STUDIO","Ansehen","Anhören","Spielen","Sprachen","DAS LIT-GNOSIS-UNIVERSUM","Jetzt ansehen","Ausgewähltes illustriertes Werbemotiv:",
    "01 · HAUPTPRODUKTION · 3:44","02 · ANIMIERTER KURZFILM · 0:34","03 · KURZFILM AUS DEM UNIVERSUM · 1:00",
    "In Vesper Span öffnet sich eine Tür im Tausch gegen eine Erinnerung. Ein Reisender muss entscheiden, ob er ein Lied aufgibt, um hindurchzugehen.","Vespera hört zwei Stimmen am Tor und erkennt, welche ein Licht statt eines Versprechens braucht.","Episode ansehen","Kurzfilm ansehen",
    "Das gesamte Streaming-Angebot entdecken","Podcast anhören","FÜR PARTNER UND KREATIVE","Produziert von Lityfied Studio.","Entdecke unsere veröffentlichten Werke, spielbaren Spiele und unabhängigen Produktionsmöglichkeiten.","Geschäftspartnerschaften entdecken","Studio-Showreel öffnen (MP4)","35 Sekunden · Veröffentlichte Werke und Aufnahmen spielbarer Spiele.",
    "Roadmap und Nachrichten","Creator-Labor","Alles entdecken","Gründer","Richtlinien","Hauptnavigation","Sprachen der Startseite","Studio-Ressourcen","Lityfied-Startseite","Showreel abgeschlossener Werke von Lityfied Studio"],
  ko: ["본문으로 건너뛰기","독립 스튜디오","감상","듣기","플레이","언어","LIT GNOSIS 세계관","감상 시작하기","주요 홍보 일러스트:",
    "01 · 대표작 · 3:44","02 · 애니메이션 단편 · 0:34","03 · 세계관 단편 · 1:00",
    "베스퍼 스팬에서는 기억을 대가로 문이 열린다. 여행자는 문을 통과하기 위해 노래 하나를 포기할지 결정해야 한다.","베스페라는 문 앞에서 두 목소리를 듣고, 약속이 아닌 빛이 필요한 목소리가 어느 쪽인지 깨닫는다.","에피소드 보기","단편 보기",
    "전체 스트리밍 작품 탐색","팟캐스트 듣기","파트너와 창작자를 위해","Lityfied Studio 제작.","공개 작품과 플레이 가능한 게임, 독립 제작 역량을 확인하세요.","비즈니스 협력 기회 보기","스튜디오 쇼릴 열기 (MP4)","35초 · 공개 작품과 플레이 가능한 게임 영상.",
    "로드맵 및 뉴스","크리에이터 랩","모두 탐색","설립자","정책","주 메뉴","홈페이지 언어","스튜디오 자료","Lityfied 홈페이지","Lityfied Studio 완성 작품 쇼릴"],
  id: ["Lewati ke konten","STUDIO INDEPENDEN","Tonton","Dengarkan","Mainkan","Bahasa","SEMESTA LIT GNOSIS","Mulai menonton","Ilustrasi promosi pilihan:",
    "01 · PRODUKSI UTAMA · 3:44","02 · FILM PENDEK ANIMASI · 0:34","03 · FILM PENDEK SEMESTA · 1:00",
    "Di Vesper Span, sebuah pintu terbuka dengan imbalan kenangan. Seorang pengembara harus memutuskan apakah akan merelakan sebuah lagu untuk melewatinya.","Vespera mendengar dua suara di gerbang dan memahami mana yang membutuhkan cahaya, bukan janji.","Tonton episode","Tonton film pendek",
    "Jelajahi seluruh katalog streaming","Dengarkan podcast","UNTUK MITRA DAN KREATOR","Diproduksi oleh Lityfied Studio.","Temukan karya terbit, gim yang dapat dimainkan, dan kemampuan produksi independen kami.","Jelajahi kemitraan bisnis","Buka showreel studio (MP4)","35 detik · Karya terbit dan cuplikan gim yang dapat dimainkan.",
    "Peta jalan dan berita","Laboratorium kreator","Jelajahi semua","Pendiri","Kebijakan","Navigasi utama","Bahasa halaman utama","Sumber daya studio","Beranda Lityfied","Showreel karya selesai Lityfied Studio"]
} as const;
export type StreamLocale = keyof typeof rows;
export function streamHomeCopy(locale:StreamLocale):Record<StreamKey,string> {
  const row=rows[locale];
  if(row.length!==streamKeys.length) throw new Error("Incomplete cinematic homepage locale");
  return Object.fromEntries(streamKeys.map((key,i)=>[key,row[i]])) as Record<StreamKey,string>;
}
