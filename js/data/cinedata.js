/* =========================================================
   Parts 27 + 28 data: cinematic intro and events, dynamic
   music moods, story expansion (chapter challenges, chapter
   completion rewards, chapter conversations), translations of
   story text and new UI text (English / Bangla / German).
   All text, music and visuals are original to this project
   (music and sound are synthesised in the browser; nothing is
   sampled or licensed from elsewhere).
   ========================================================= */

/* ---------- new UI text (keys) ---------- */
Object.assign(LANG.en, {
  'c27.skip': 'SKIP ▸', 'c27.skipHint': 'Any key or tap skips', 'c27.yourSurvivor': 'YOUR SURVIVOR', 'c27.tagline': 'Survive 100 days.',
  'c27.cap1': 'A storm took the Meridian in a single night.', 'c27.cap2': 'Five islands lie hidden inside the Storm Wall.', 'c27.cap3': 'On one beach, a small camp of survivors keeps a fire burning.',
  'c27.cap4': 'Shipwrecked. Stranded. Not alone.',
  'c27.island': 'FIRST LANDFALL', 'c27.chapter': 'CHAPTER {n}', 'c27.chapterDone': 'CHAPTER COMPLETE', 'c27.hidden': 'HIDDEN PLACE FOUND', 'c27.mission': 'MISSION COMPLETE', 'c27.clan': 'CLAN EVENT',
  'c27.continue': 'CONTINUE', 'c27.skipText': 'Show all', 'c27.talkAbout': 'Let\'s talk about what\'s ahead.', 'c27.convDone': 'Conversation finished',
  'c27.feedTitle': 'Notifications', 'c27.watchIntro': 'Watch the intro', 'c27.challenge': 'Chapter challenge', 'c27.rewards': 'Rewards: {r}',
  'set.introMode': 'Intro cinematic', 'set.introMode.d': 'Always: the full intro at every start. First time: full once, then only the logo. Off: straight to loading. You can always skip it.',
  'set.cineEvents': 'Cinematic moments', 'set.cineEvents.d': 'Short camera sequences for a new island, chapters, hidden places and important missions. Cards: title cards only, no camera moves. They never start in danger, in combat, underwater or while driving.',
  'set.subtitles': 'Subtitles', 'set.subtitles.d': 'Captions in cinematics and speech bubbles over characters. The dialogue window always shows its text (the game has no voice acting).',
  'set.reduceMotion.d': 'Turns off menu animations, sliding panels, cinematic camera moves and the level-up animation.',
  'set.typeSpeed': 'Dialogue text speed', 'set.typeSpeed.d': 'How fast dialogue text appears. Instant shows whole lines at once.',
  'set.charVol': 'Character sound volume', 'set.charVol.d': 'Your footsteps, jumps, swimming, eating, drinking and getting hurt.',
  'set.voiceVol': 'Voice volume', 'set.voiceVol.d': 'Dialogue voices (synthesised speech sounds; the game has no recorded voice acting).',
  'opt.first': 'First time only', 'opt.cards': 'Cards only', 'opt.instant': 'Instant', 'opt.fast': 'Fast', 'opt.slow': 'Slow',
});
Object.assign(LANG.bn, {
  'c27.skip': 'এড়িয়ে যান ▸', 'c27.skipHint': 'যেকোনো কী বা ট্যাপে এড়ানো যায়', 'c27.yourSurvivor': 'আপনার সার্ভাইভার', 'c27.tagline': '১০০ দিন টিকে থাকুন।',
  'c27.cap1': 'এক রাতের ঝড়েই মেরিডিয়ান জাহাজ হারিয়ে গেল।', 'c27.cap2': 'ঝড়ের প্রাচীরের ভেতরে লুকিয়ে আছে পাঁচটি দ্বীপ।', 'c27.cap3': 'এক সৈকতে ছোট্ট একদল মানুষ আগুন জ্বালিয়ে রেখেছে।',
  'c27.cap4': 'জাহাজডুবি। নিঃসঙ্গ। তবু একা নন।',
  'c27.island': 'প্রথম অবতরণ', 'c27.chapter': 'অধ্যায় {n}', 'c27.chapterDone': 'অধ্যায় সম্পূর্ণ', 'c27.hidden': 'লুকানো জায়গা পাওয়া গেছে', 'c27.mission': 'মিশন সম্পূর্ণ', 'c27.clan': 'ক্ল্যান ইভেন্ট',
  'c27.continue': 'চালিয়ে যান', 'c27.skipText': 'পুরোটা দেখান', 'c27.talkAbout': 'সামনে কী আছে, চলুন কথা বলি।', 'c27.convDone': 'কথোপকথন শেষ',
  'c27.feedTitle': 'বিজ্ঞপ্তি', 'c27.watchIntro': 'ইন্ট্রো দেখুন', 'c27.challenge': 'অধ্যায়ের চ্যালেঞ্জ', 'c27.rewards': 'পুরস্কার: {r}',
  'set.introMode': 'ইন্ট্রো সিনেমাটিক', 'set.introMode.d': 'সবসময়: প্রতিবার পুরো ইন্ট্রো। প্রথমবার: একবার পুরো, তারপর শুধু লোগো। বন্ধ: সরাসরি লোডিং। যেকোনো সময় এড়ানো যায়।',
  'set.cineEvents': 'সিনেমাটিক মুহূর্ত', 'set.cineEvents.d': 'নতুন দ্বীপ, অধ্যায়, লুকানো জায়গা ও গুরুত্বপূর্ণ মিশনে ছোট ক্যামেরা দৃশ্য। কার্ড: শুধু শিরোনাম কার্ড। বিপদে, যুদ্ধে, পানির নিচে বা গাড়ি চালানোর সময় কখনো শুরু হয় না।',
  'set.subtitles': 'সাবটাইটেল', 'set.subtitles.d': 'সিনেমাটিকের ক্যাপশন ও চরিত্রের মাথার ওপরের কথার বুদবুদ। সংলাপ জানালায় লেখা সবসময় থাকে (গেমে ভয়েস অভিনয় নেই)।',
  'set.typeSpeed': 'সংলাপের লেখার গতি', 'set.typeSpeed.d': 'সংলাপের লেখা কত দ্রুত আসবে। তাৎক্ষণিক: পুরো লাইন একবারে।',
  'set.charVol': 'চরিত্রের শব্দের ভলিউম', 'set.charVol.d': 'আপনার পায়ের শব্দ, লাফ, সাঁতার, খাওয়া, পান করা ও আঘাত।',
  'set.voiceVol': 'কণ্ঠের ভলিউম', 'set.voiceVol.d': 'সংলাপের কণ্ঠ (সিন্থেসাইজড শব্দ; গেমে রেকর্ড করা ভয়েস অভিনয় নেই)।',
  'opt.first': 'শুধু প্রথমবার', 'opt.cards': 'শুধু কার্ড', 'opt.instant': 'তাৎক্ষণিক', 'opt.fast': 'দ্রুত', 'opt.slow': 'ধীর', 'opt.de': 'Deutsch (German)',
  'opt.always': 'সবসময়', 'sec.combat': 'যুদ্ধ',
  'set.sfxVol': 'ইফেক্টের ভলিউম', 'set.sfxVol.d': 'যন্ত্রপাতি, প্রাণী, যানবাহন, নির্মাণ ও পরিবেশের ইফেক্ট।', 'set.ambientVol.d': 'বাতাস, ঢেউ, বৃষ্টি, বজ্র, বন, গুহা, পানির নিচ, পাখি ও ঝিঁঝিঁপোকা।',
  'set.reduceMotion.d': 'মেনুর অ্যানিমেশন, সরে আসা প্যানেল, সিনেমাটিক ক্যামেরা চলাচল ও লেভেল-আপ অ্যানিমেশন বন্ধ করে।',
});
Object.assign(LANG.de, {
  'c27.skip': 'ÜBERSPRINGEN ▸', 'c27.skipHint': 'Beliebige Taste oder Tippen überspringt', 'c27.yourSurvivor': 'DEIN ÜBERLEBENDER', 'c27.tagline': 'Überlebe 100 Tage.',
  'c27.cap1': 'Ein Sturm nahm die Meridian in einer einzigen Nacht.', 'c27.cap2': 'Fünf Inseln liegen verborgen hinter der Sturmwand.', 'c27.cap3': 'An einem Strand hält eine kleine Gruppe Überlebender ein Feuer am Brennen.',
  'c27.cap4': 'Schiffbrüchig. Gestrandet. Nicht allein.',
  'c27.island': 'ERSTE LANDUNG', 'c27.chapter': 'KAPITEL {n}', 'c27.chapterDone': 'KAPITEL ABGESCHLOSSEN', 'c27.hidden': 'VERSTECKTER ORT GEFUNDEN', 'c27.mission': 'MISSION ABGESCHLOSSEN', 'c27.clan': 'CLAN-EREIGNIS',
  'c27.continue': 'WEITER', 'c27.skipText': 'Alles zeigen', 'c27.talkAbout': 'Lass uns über das reden, was vor uns liegt.', 'c27.convDone': 'Gespräch beendet',
  'c27.feedTitle': 'Benachrichtigungen', 'c27.watchIntro': 'Intro ansehen', 'c27.challenge': 'Kapitel-Herausforderung', 'c27.rewards': 'Belohnungen: {r}',
  'set.introMode': 'Intro-Zwischensequenz', 'set.introMode.d': 'Immer: das ganze Intro bei jedem Start. Nur beim ersten Mal: einmal ganz, danach nur das Logo. Aus: direkt zum Laden. Du kannst es immer überspringen.',
  'set.cineEvents': 'Filmische Momente', 'set.cineEvents.d': 'Kurze Kamerafahrten bei einer neuen Insel, Kapiteln, versteckten Orten und wichtigen Missionen. Karten: nur Titelkarten, keine Kamerafahrt. Sie starten nie in Gefahr, im Kampf, unter Wasser oder beim Fahren.',
  'set.subtitles': 'Untertitel', 'set.subtitles.d': 'Untertitel in Zwischensequenzen und Sprechblasen über Figuren. Das Dialogfenster zeigt seinen Text immer (das Spiel hat keine Sprachausgabe).',
  'set.typeSpeed': 'Dialog-Textgeschwindigkeit', 'set.typeSpeed.d': 'Wie schnell Dialogtext erscheint. Sofort zeigt ganze Zeilen auf einmal.',
  'set.charVol': 'Charakter-Lautstärke', 'set.charVol.d': 'Deine Schritte, Sprünge, Schwimmen, Essen, Trinken und Verletzungen.',
  'set.voiceVol': 'Stimmenlautstärke', 'set.voiceVol.d': 'Dialogstimmen (synthetisierte Sprechlaute; das Spiel hat keine aufgenommene Sprachausgabe).',
  'opt.first': 'Nur beim ersten Mal', 'opt.cards': 'Nur Karten', 'opt.instant': 'Sofort', 'opt.fast': 'Schnell', 'opt.slow': 'Langsam', 'act.story': 'Geschichte & Kapitel',
});

/* ---------- story text translations (chapter cards and story events) ---------- */
const STORY_TR = {
  bn: {
    ch: {
      1: ['শুরু', 'লবণমাখা মুখে গরম বালুর ওপর আপনার ঘুম ভাঙে। মেরিডিয়ান নেই। দ্বীপের ভেতরে কোথাও এমন এক কম্পাঙ্কে গুঞ্জন হচ্ছে, যা কোনো রেডিওর ধরার কথা নয়।', ['প্রথম দিনগুলো টিকে থাকুন', 'একটি আশ্রয় বানান', 'গুঞ্জনটা কী, খুঁজে বের করুন']],
      2: ['ঘাঁটি স্থাপন', 'মেরিডিয়ানের অন্যরা এখন আপনার দিকে তাকিয়ে। শক্ত ঘাঁটি, নিজের ফলানো খাবার, টেকসই যন্ত্র — আর প্রশ্ন, আপনার আগে এখানে কারা থাকত।', ['আরও শক্ত ঘাঁটি গড়ুন', 'নিজের খাবার ফলান', 'পরিত্যক্ত ক্যাম্প খুঁজে দেখুন', 'বুড়ো টম আসলে কে, জানুন']],
      3: ['অজানা', 'ধ্বংসাবশেষগুলো যেকোনো মানচিত্রের চেয়ে পুরোনো। লগবইয়ের পাতা, খোদাই করা পাথর, বাতিঘর আঁকা একটি ব্যাজ — কিছুই কাকতালীয় নয়।', ['লুকানো জায়গাগুলো ঘুরে দেখুন', 'জাহাজের লগ উদ্ধার করুন', 'অভিযানের ব্যাজ খুঁজুন']],
      4: ['মরুভূমির ওপারে', 'শান্ত দিনে ঝড়ের প্রাচীর ছোট নৌকা যেতে দেয়। রেডিও টাওয়ার যদি জঙ্গলের দিকে ইশারা করে, উত্তরও সেখানেই।', ['একটি যানবাহন সারান', 'জঙ্গল দ্বীপে পৌঁছান', 'সেখানে যে-ই থাকুক, তার সাথে দেখা করুন']],
      5: ['হারানো মানুষেরা', 'আপনিই প্রথম জাহাজডুবি নন। ভেষজবিদ, খনিশ্রমিক, পণ্ডিত — ছড়িয়ে থাকা দল, প্রত্যেকের কাছে অতীতের এক টুকরো।', ['বেঁচে থাকা দলগুলোর সাথে দেখা করুন', 'তাদের বিশ্বাস অর্জন করুন', 'দ্বীপে যে শিকার করে, তার মুখোমুখি হোন']],
      6: ['দ্বীপের রহস্য', 'বিস্মৃত দ্বীপ সবকিছু মনে রাখে। এর ভূগর্ভস্থ সমাধিগুলো ওয়েফেয়ারারদের গল্পে — আর অভিযানের ভুলে — ভরা।', ['বিস্মৃত দ্বীপে পৌঁছান', 'প্রাচীন নিদর্শন উদ্ধার করুন', 'উন্নত কারিগরি আয়ত্ত করুন']],
      7: ['বিস্তার', 'পাঁচ দ্বীপ, এক জনগোষ্ঠী। আসন্ন ঝড়ে দ্বীপপুঞ্জকে টিকতে হলে আপনার বসতিকে বড় হতে হবে।', ['শক্তিশালী বসতি গড়ুন', 'দ্বীপগুলো যুক্ত করুন', 'বড় ঝড়গুলো পার করুন']],
      8: ['রহস্য', 'মেরু বাতিঘর এখনো সংকেত পাঠায়। টাইডস্টোন তিন জায়গায় ফেটে গেছে — আর এর টুকরোগুলো ছড়িয়ে আছে সেখানে, যেদিকে স্যালভেজাররা পালিয়েছিল।', ['বরফ আর বাতিঘরে পৌঁছান', 'টাইডস্টোনের তিন টুকরো উদ্ধার করুন', 'পুরো সত্য জানুন']],
      9: ['শেষ প্রস্তুতি', 'রাস্টি বলে, টুকরোগুলোর সাথে মানানসই একটি কোর সে বানাতে পারবে — যদি আপনি সব এনে দেন। ঝড় প্রতি রাতেই আরও খারাপ হচ্ছে।', ['বিকন কোর বানান', 'ঘাঁটি সুরক্ষিত করুন', 'শেষ যাত্রার রসদ জোগাড় করুন']],
      10: ['শেষ অধ্যায়', 'রাতে আগ্নেয়গিরির মুখ লাল হয়ে জ্বলে। টাইডস্টোন জোড়া লাগান, আর শততম সূর্যোদয় পর্যন্ত টিকে থাকুন।', ['ক্যালডেরা ভল্টে পৌঁছান', 'টাইডস্টোন জোড়া লাগান', '১০০ দিন টিকে থাকুন']],
    },
    ev: {
      ev_arrival: ['মানচিত্রহীন সৈকত', 'আপনি এমন এক সৈকতে জেগে ওঠেন, যা কোনো মানচিত্রে নেই; পাশে মেরিডিয়ানের লাইফবোটের ভাঙা অংশ। বালিয়াড়ি থেকে একদল সঙ্গী হাত নাড়ছে।'],
      ev_first_mystery: ['প্রথম রহস্য', 'রেডিও টাওয়ারটি বানিয়েছিল কয়েক দশক আগে আসা মানুষেরা — আর এটা এখনো কিছু একটা শুনছে।'],
      ev_abandoned_camp: ['কেউ এখানে ছিল', 'আপনার অনেক আগে একটি অভিযান এখানে ক্যাম্প করেছিল। তারা তাড়াহুড়ো করে চলে যায় — আর একজন থেকে যায়।'],
      ev_first_survivor: ['শেষ রক্ষক', 'বুড়ো টম কোনো জাহাজডুবি নয়। সে থমাস হালডেন, অভিযানের শেষ রক্ষক — আর সে আপনার মতো কারও অপেক্ষায় ছিল।'],
      ev_new_island: ['নতুন তীর', 'ঝড়ের প্রাচীরের শান্ত পথের ওপারে আরেকটি দ্বীপ — আর সেখানে কেউ আগুন জ্বালিয়ে রেখেছে।'],
      ev_survivor_groups: ['হারানো মানুষেরা', 'ভেষজবিদ, খনিশ্রমিক, পণ্ডিত: অভিযানের সন্তানেরা দ্বীপজুড়ে ছড়িয়ে আছে। একসাথে হলে হয়তো যথেষ্ট।'],
      ev_storms: ['ঝড়ের মৌসুম', 'এখন ঝড় আরও ঘন ঘন আসছে, প্রতিটি দ্বীপ ঘিরে। ঝড়ের প্রাচীর আরও আঁটসাঁট হচ্ছে।'],
      ev_hidden: ['প্রতিধ্বনির ভল্ট', 'বিস্মৃত দ্বীপের নিচে দেয়ালগুলো টাইডস্টোনের কণ্ঠে উত্তর দেয়।'],
      ev_truth: ['সত্য', 'একশো দিন আসলে এক উল্টো গণনা। পাথর জোড়া লাগান, নইলে ঝড় দ্বীপগুলো গিলে খাবে।'],
      ev_final: ['সমুদ্র শান্ত', 'টাইডস্টোন আবার শান্ত সুরে গুঞ্জন করে। দূর সমুদ্রে, চল্লিশ বছরে প্রথমবার, একটি জাহাজের ভেঁপু সাড়া দেয়।'],
    },
  },
  de: {
    ch: {
      1: ['Der Anfang', 'Du erwachst auf heißem Sand, Salz im Mund. Die Meridian ist fort. Irgendwo im Inland summt etwas auf einer Frequenz, die kein Radio empfangen sollte.', ['Überlebe die ersten Tage', 'Baue einen Unterschlupf', 'Finde heraus, was das Summen ist']],
      2: ['Ein Lager errichten', 'Die anderen von der Meridian schauen jetzt auf dich. Eine richtige Basis, Essen, das wächst, Werkzeug, das hält — und die Frage, wer vor dir hier lebte.', ['Baue eine stärkere Basis', 'Baue eigenes Essen an', 'Durchsuche das verlassene Lager', 'Finde heraus, wer der alte Tom wirklich ist']],
      3: ['Das Unbekannte', 'Die Ruinen sind älter als jede Karte. Die Logbuchseiten, die gemeißelten Steine, ein Abzeichen mit einem Leuchtturm — nichts davon ist Zufall.', ['Erkunde die versteckten Orte', 'Birg das Schiffslogbuch', 'Finde das Expeditionsabzeichen']],
      4: ['Jenseits der Wüste', 'An ruhigen Tagen lässt die Sturmwand kleine Boote durch. Wenn der Funkturm zum Dschungel zeigt, liegen die Antworten im Dschungel.', ['Repariere ein Fahrzeug', 'Erreiche die Dschungelinsel', 'Triff, wer auch immer dort lebt']],
      5: ['Die verlorenen Überlebenden', 'Du bist nicht der erste Schiffbrüchige. Kräuterkundige, Bergleute, Gelehrte — verstreute Gruppen, jede mit einem Stück der Vergangenheit.', ['Triff die Überlebendengruppen', 'Gewinne ihr Vertrauen', 'Stelle dich dem, was auf den Inseln jagt']],
      6: ['Inselgeheimnisse', 'Die Vergessene Insel erinnert sich an alles. Ihre Katakomben sind voll von der Geschichte der Wayfarer — und den Fehlern der Expedition.', ['Erreiche die Vergessene Insel', 'Birg uralte Relikte', 'Meistere fortgeschrittenes Handwerk']],
      7: ['Ausbreitung', 'Fünf Inseln, ein Volk. Wenn der Archipel die kommenden Stürme überstehen soll, muss deine Siedlung wachsen.', ['Baue eine starke Siedlung', 'Verbinde die Inseln', 'Überstehe die großen Stürme']],
      8: ['Das Rätsel', 'Das Polarfeuer sendet noch immer. Der Gezeitenstein ist an drei Stellen gesprungen — und seine Splitter liegen dort, wohin die Bergungsleute flohen.', ['Erreiche den Schnee und das Leuchtfeuer', 'Birg die drei Gezeitensteinsplitter', 'Erfahre die ganze Wahrheit']],
      9: ['Letzte Vorbereitung', 'Rusty sagt, er kann einen Kern bauen, der zu den Splittern passt — wenn du ihm alles bringst. Die Stürme werden jede Nacht schlimmer.', ['Baue den Leuchtfeuerkern', 'Befestige deine Basis', 'Sammle Vorräte für die letzte Reise']],
      10: ['Das letzte Kapitel', 'Nachts glüht die Caldera rot. Repariere den Gezeitenstein und überlebe bis zum hundertsten Sonnenaufgang.', ['Erreiche das Caldera-Gewölbe', 'Repariere den Gezeitenstein', 'Überlebe 100 Tage']],
    },
    ev: {
      ev_arrival: ['Ein Strand auf keiner Karte', 'Du erwachst an einem Strand, der auf keiner Karte steht, neben dem Wrack des Rettungsboots der Meridian. Von den Dünen winkt eine kleine Gruppe Überlebender.'],
      ev_first_mystery: ['Das erste Rätsel', 'Der Funkturm wurde von Menschen gebaut, die vor Jahrzehnten hierherkamen — und er lauscht noch immer auf etwas.'],
      ev_abandoned_camp: ['Jemand war hier', 'Lange vor dir lagerte hier eine Expedition. Sie brach in Eile auf — und einer von ihnen blieb.'],
      ev_first_survivor: ['Der letzte Wächter', 'Der alte Tom ist kein Schiffbrüchiger. Er ist Thomas Halden, der letzte Wächter der Expedition — und er hat auf jemanden wie dich gewartet.'],
      ev_new_island: ['Ein neues Ufer', 'Hinter der ruhigen Gasse der Sturmwand liegt eine weitere Insel — und dort hält jemand ein Feuer am Brennen.'],
      ev_survivor_groups: ['Die verlorenen Überlebenden', 'Kräuterkundige, Bergleute, Gelehrte: die Kinder der Expedition, verstreut über die Inseln. Gemeinsam könnten sie genug sein.'],
      ev_storms: ['Die Zeit der Stürme', 'Die Stürme kommen jetzt öfter und kreisen um jede Insel. Die Sturmwand zieht sich zusammen.'],
      ev_hidden: ['Das Gewölbe der Echos', 'Unter der Vergessenen Insel antworten die Wände mit der Stimme des Gezeitensteins.'],
      ev_truth: ['Die Wahrheit', 'Die hundert Tage sind ein Countdown. Repariere den Stein, oder der Sturm verschlingt die Inseln.'],
      ev_final: ['Das Meer ruht', 'Der Gezeitenstein summt wieder einen ruhigen Ton. Weit draußen auf See antwortet zum ersten Mal seit vierzig Jahren das Horn eines Schiffes.'],
    },
  },
};

/* ---------- cinematic intro (in the real lobby island world, with the real survivor) ---------- */
// times in seconds; shots are camera paths relative to the beach-camp stage (s), its forward (d) and right (r) vectors
const INTRO = {
  duration: 25,
  shortDuration: 3.2, // logo only (introMode 'first' after the first viewing)
  logoUntil: 3.0,
  captions: [[3.4, 'c27.cap1'], [8.6, 'c27.cap2'], [13.4, 'c27.cap3'], [17.4, 'name'], [21.4, 'c27.cap4']],
  cuts: [3.0, 8.4, 13.2, 17.2, 21.2], // short dips to black between shots (smooth transitions)
  musicCues: [[0, 'cinematic']],
};

/* ---------- in-game cinematic moments ---------- */
const CINE_EVENTS = {
  island: { title: 'c27.island', secs: 5.5, cam: 'orbit', sfx: 'reward' },
  chapter: { title: 'c27.chapter', secs: 5, cam: 'push', sfx: 'bell' },
  chapterDone: { title: 'c27.chapterDone', secs: 5, cam: 'orbit', sfx: 'victory' },
  hidden: { title: 'c27.hidden', secs: 4.5, cam: 'reveal', sfx: 'treasure' },
  mission: { title: 'c27.mission', secs: 4, cam: 'orbit', sfx: 'victory' },
  clan: { title: 'c27.clan', secs: 4, cam: null, sfx: 'bell' },
};

/* ---------- dynamic music moods (all synthesised; see AudioManager) ---------- */
// chords are MIDI note triads; len = seconds per bar; arp = plucks per bar; drum: 0 none, 1 soft, 2 heartbeat, 3 pulse
const MUSIC_MOODS = {
  menu: { chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], len: 3.2, pad: 0.02, cut: 900, arp: 8, drum: 1, bass: 0.09 },
  lobby: { chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], len: 3.2, pad: 0.02, cut: 650, arp: 8, drum: 1, bass: 0.09 },
  cinematic: { chords: [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]], len: 4.0, pad: 0.03, cut: 1200, arp: 4, drum: 4, bass: 0.12, swell: true },
  explore: { chords: [[48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60]], len: 4.0, pad: 0.012, cut: 700, arp: 6, drum: 0, bass: 0.07 },
  survival: { chords: [[57, 60, 64], [52, 55, 59], [53, 57, 60], [52, 56, 59]], len: 5.0, pad: 0.014, cut: 520, arp: 2, drum: 2, bass: 0.1 },
  mission: { chords: [[52, 55, 59], [48, 52, 55], [50, 54, 57], [47, 50, 54]], len: 2.6, pad: 0.012, cut: 800, arp: 8, drum: 3, bass: 0.11, pulse: true },
  base: { chords: [[53, 57, 60], [48, 52, 55], [50, 53, 57], [46, 50, 53]], len: 4.4, pad: 0.016, cut: 750, arp: 4, drum: 0, bass: 0.08 },
};
const MUSIC_MOOD_ALIAS = { intro: 'menu', game: 'explore' };

/* ---------- story expansion: chapter challenges (optional, from camp NPCs, offered in conversations) ---------- */
// objectives use the existing QuestManager types; counters run from acceptance; 'clanOrCamp' = in a clan, or three camp friends
const CHAPTER_CHALLENGES = [
  { id: 'cc_01', npc: 'tom', chapter: 1, name: 'First Footing', desc: 'Tom wants you to know the island before it knows you: find one of its new places and get your feet wet.', obj: [{ type: 'stat', stat: 'found_xplace', goal: 1, label: 'Discover a new place' }, { type: 'stat', stat: 'swims', goal: 1, label: 'Go for a swim' }], reward: { xp: 120, coins: 60, items: { bandage: 2 }, friend: 6 } },
  { id: 'cc_02', npc: 'lena', chapter: 2, name: 'Kitchen Garden', desc: 'Lena wants proof the camp can feed itself.', obj: [{ type: 'stat', stat: 'harvested', goal: 3, label: 'Harvest crops' }, { type: 'stat', stat: 'meals_cooked', goal: 2, label: 'Cook meals' }], reward: { xp: 180, coins: 90, items: { compost: 2, seed_tomato: 4 }, friend: 6 } },
  { id: 'cc_03', npc: 'jonas', chapter: 3, name: 'Under the Surface', desc: 'Jonas thinks the answers are underground. Enter a cave and read a carved clue.', obj: [{ type: 'stat', stat: 'caves_entered', goal: 1, label: 'Enter a cave' }, { type: 'stat', stat: 'clues_read', goal: 1, label: 'Read a carved clue' }], reward: { xp: 220, coins: 110, items: { torch: 1, rope: 3 }, friend: 6 } },
  { id: 'cc_04', npc: 'rusty', chapter: 4, name: 'Open Water', desc: 'Rusty wants to know the boats hold. Make a sea crossing.', obj: [{ type: 'stat', stat: 'trips', goal: 1, label: 'Travel to another island' }], reward: { xp: 260, coins: 140, items: { fuel_can: 1, engine_part: 1 }, friend: 6 } },
  { id: 'cc_05', npc: 'koa', chapter: 5, name: 'The Gathering', desc: 'Koa says no one survives the Storm Wall alone. Stand with a clan — or win the trust of three camp survivors.', obj: [{ type: 'clanOrCamp', friends: 3, label: 'Join a clan or befriend 3 survivors' }], reward: { xp: 300, coins: 150, items: { herbal_tea: 2 }, friend: 8 }, clanStory: true },
  { id: 'cc_06', npc: 'mira', chapter: 6, name: 'Old Gold', desc: 'Mira has heard of buried expedition money. Dig up a treasure.', obj: [{ type: 'stat', stat: 'treasures_dug', goal: 1, label: 'Dig up a treasure' }], reward: { xp: 320, coins: 220, items: { shell_necklace: 1 }, friend: 6 } },
  { id: 'cc_07', npc: 'ada', chapter: 7, name: 'Stronghold', desc: 'Ada wants walls that outlast the great storms.', obj: [{ type: 'stat', stat: 'upgrades', goal: 3, label: 'Upgrade structures' }, { type: 'stat', stat: 'storms_survived', goal: 1, label: 'Survive a storm' }], reward: { xp: 360, coins: 200, items: { stone_bricks: 12, nails: 10 }, friend: 6 } },
  { id: 'cc_08', npc: 'jonas', chapter: 8, name: 'Deep Blue', desc: 'The Salvagers sank what they could not carry. Find underwater sites and the life around them.', obj: [{ type: 'stat', stat: 'found_under', goal: 2, label: 'Discover underwater sites' }, { type: 'stat', stat: 'marine_kinds', goal: 2, label: 'Spot sea animals' }], reward: { xp: 420, coins: 240, items: { oxygen_tank: 1 }, friend: 6 } },
  { id: 'cc_09', npc: 'rusty', chapter: 9, name: 'Supply Run', desc: 'Rusty needs everything for the core. Complete two expeditions.', obj: [{ type: 'stat', stat: 'xmissions_done', goal: 2, label: 'Complete expeditions' }], reward: { xp: 480, coins: 280, items: { repair_kit: 2 }, friend: 6 } },
  { id: 'cc_10', npc: 'tom', chapter: 10, name: 'Hold the Line', desc: 'The last nights are the hardest. Keep the predators back and see three more sunrises.', obj: [{ type: 'stat', stat: 'predators_repelled', goal: 2, label: 'Drive off predators' }, { type: 'stat', stat: 'days', goal: 3, label: 'Survive days' }], reward: { xp: 600, coins: 320, items: { survival_meal: 3 }, friend: 10 } },
];
const CHAPTER_DAY = (n) => (STORY_CHAPTERS.find((c) => c.n === n) || { days: [1] }).days[0];
for (const c of CHAPTER_CHALLENGES) { c.cat = 'Chapter Challenge'; c.req = Object.assign({ day: CHAPTER_DAY(c.chapter) }, c.req || {}); }
if (typeof QUESTS !== 'undefined') QUESTS.push(...CHAPTER_CHALLENGES);
/* rewards for finishing every main-story quest of a chapter (once per world) */
const CHAPTER_REWARDS = { 1: { xp: 150, coins: 80 }, 2: { xp: 220, coins: 120 }, 3: { xp: 280, coins: 150 }, 4: { xp: 340, coins: 180 }, 5: { xp: 400, coins: 210 }, 6: { xp: 460, coins: 240 }, 7: { xp: 520, coins: 270 }, 8: { xp: 600, coins: 300 }, 9: { xp: 680, coins: 340 }, 10: { xp: 800, coins: 400 } };
const CHALLENGE_TR = {
  bn: { cc_01: 'প্রথম পদক্ষেপ', cc_02: 'রান্নাঘরের বাগান', cc_03: 'মাটির নিচে', cc_04: 'খোলা সমুদ্র', cc_05: 'মিলনমেলা', cc_06: 'পুরোনো সোনা', cc_07: 'দুর্গ', cc_08: 'গভীর নীল', cc_09: 'রসদ অভিযান', cc_10: 'শেষ পর্যন্ত লড়াই' },
  de: { cc_01: 'Erster Halt', cc_02: 'Küchengarten', cc_03: 'Unter der Oberfläche', cc_04: 'Offenes Wasser', cc_05: 'Die Versammlung', cc_06: 'Altes Gold', cc_07: 'Festung', cc_08: 'Tiefes Blau', cc_09: 'Versorgungsfahrt', cc_10: 'Die Stellung halten' },
};

/* ---------- chapter conversations (dialogue trees; text in en / bn / de; expressions drive the NPC face) ---------- */
// node: { who: 'npc' | 'you', expr, t: [en, bn, de], next | choices: [{ t: [en, bn, de], next, effect }] }
// effects: accept (quest id), friend (n), flag (story flag name) — each applied once per world
const DIALOGUES = [
  { id: 'dlg_01', npc: 'tom', chapter: 1, title: ['The hum in the hills', 'পাহাড়ের গুঞ্জন', 'Das Summen in den Hügeln'], nodes: {
    start: { who: 'npc', expr: 'confused', t: ['You hear it too, don\'t you? That hum at night. Most people pretend they don\'t.', 'আপনিও শুনতে পান, তাই না? রাতের ওই গুঞ্জন। বেশিরভাগ মানুষ না শোনার ভান করে।', 'Du hörst es auch, oder? Dieses Summen in der Nacht. Die meisten tun so, als hörten sie nichts.'],
      choices: [{ t: ['What is it?', 'ওটা কী?', 'Was ist das?'], next: 'what' }, { t: ['I\'m more worried about tonight\'s dinner.', 'আমি বরং রাতের খাবার নিয়ে চিন্তিত।', 'Ich mache mir eher Sorgen ums Abendessen.'], next: 'food' }] },
    what: { who: 'npc', expr: 'sad', t: ['Something old. Older than me, and I\'m very old. Learn the island first — every path, every pool. Then we talk.', 'পুরোনো কিছু। আমার চেয়েও পুরোনো, আর আমি অনেক বুড়ো। আগে দ্বীপটা চিনুন — প্রতিটা পথ, প্রতিটা জলাশয়। তারপর কথা হবে।', 'Etwas Altes. Älter als ich, und ich bin sehr alt. Lerne erst die Insel kennen — jeden Pfad, jeden Tümpel. Dann reden wir.'], next: 'offer' },
    food: { who: 'npc', expr: 'happy', t: ['Ha! A practical one. Good. Practical people live longer here. But they also explore.', 'হা! বাস্তববাদী মানুষ। ভালো। বাস্তববাদীরা এখানে বেশিদিন বাঁচে। তবে তারা ঘুরেও দেখে।', 'Ha! Ein praktischer Mensch. Gut. Praktische Leute leben hier länger. Aber sie erkunden auch.'], next: 'offer' },
    offer: { who: 'npc', expr: 'neutral', t: ['Find one of the island\'s hidden places and don\'t be afraid of the water. Do that, and I\'ll know you\'re staying.', 'দ্বীপের কোনো লুকানো জায়গা খুঁজে বের করুন, আর পানিকে ভয় পাবেন না। এটা করলে বুঝব, আপনি থাকতে এসেছেন।', 'Finde einen der verborgenen Orte der Insel und hab keine Angst vor dem Wasser. Dann weiß ich, dass du bleibst.'],
      choices: [{ t: ['I\'ll do it.', 'আমি করব।', 'Mache ich.'], next: 'end', effect: { accept: 'cc_01', friend: 2 } }, { t: ['Maybe later.', 'হয়তো পরে।', 'Vielleicht später.'], next: 'end' }] },
    end: { who: 'npc', expr: 'happy', t: ['The island rewards the curious. Usually.', 'দ্বীপ কৌতূহলীদের পুরস্কৃত করে। সাধারণত।', 'Die Insel belohnt die Neugierigen. Meistens.'] } } },
  { id: 'dlg_02', npc: 'lena', chapter: 2, title: ['Roots', 'শিকড়', 'Wurzeln'], nodes: {
    start: { who: 'npc', expr: 'happy', t: ['Look at these sprouts! Sandy soil, salty wind, and still they grow. Like us.', 'এই চারাগুলো দেখুন! বালুময় মাটি, নোনা বাতাস, তবু ওরা বাড়ছে। আমাদের মতোই।', 'Sieh dir diese Sprossen an! Sandiger Boden, salziger Wind, und trotzdem wachsen sie. Wie wir.'],
      choices: [{ t: ['Can the camp really feed itself?', 'ক্যাম্প কি সত্যিই নিজের খাবার জোগাতে পারবে?', 'Kann sich das Lager wirklich selbst versorgen?'], next: 'feed' }, { t: ['You seem happy here.', 'আপনাকে এখানে খুশি মনে হয়।', 'Du wirkst hier glücklich.'], next: 'happy' }] },
    feed: { who: 'npc', expr: 'confused', t: ['If someone grows and someone cooks, yes. Right now that someone is mostly me.', 'কেউ ফলালে আর কেউ রাঁধলে, হ্যাঁ। এখন সেই কেউটা মূলত আমি।', 'Wenn jemand anbaut und jemand kocht, ja. Im Moment bin dieser Jemand meistens ich.'], next: 'offer' },
    happy: { who: 'npc', expr: 'happy', t: ['Happier than I was on the ship, dear. Here my hands matter.', 'জাহাজে যতটা ছিলাম, তার চেয়ে বেশি। এখানে আমার হাত দুটোর দাম আছে।', 'Glücklicher als auf dem Schiff, Liebes. Hier zählen meine Hände.'], next: 'offer' },
    offer: { who: 'npc', expr: 'neutral', t: ['Harvest a few crops and cook a couple of meals. Show the others it can be done.', 'কিছু ফসল তুলুন আর দুয়েকবার রান্না করুন। অন্যদের দেখান, এটা সম্ভব।', 'Ernte ein paar Pflanzen und koche ein, zwei Mahlzeiten. Zeig den anderen, dass es geht.'],
      choices: [{ t: ['Count on me.', 'আমার ওপর ভরসা রাখুন।', 'Verlass dich auf mich.'], next: 'end', effect: { accept: 'cc_02', friend: 2 } }, { t: ['Not today.', 'আজ না।', 'Heute nicht.'], next: 'end' }] },
    end: { who: 'npc', expr: 'happy', t: ['Wash your hands before you come to my kitchen!', 'আমার রান্নাঘরে আসার আগে হাত ধুয়ে নেবেন!', 'Wasch dir die Hände, bevor du in meine Küche kommst!'] } } },
  { id: 'dlg_03', npc: 'jonas', chapter: 3, title: ['Older than maps', 'মানচিত্রের চেয়ে পুরোনো', 'Älter als Karten'], nodes: {
    start: { who: 'npc', expr: 'surprised', t: ['The carvings in the ruins — they\'re directions! Someone wanted to be followed underground.', 'ধ্বংসাবশেষের খোদাইগুলো — ওগুলো দিকনির্দেশ! কেউ চেয়েছিল মাটির নিচে তাকে অনুসরণ করা হোক।', 'Die Gravuren in den Ruinen — das sind Wegweiser! Jemand wollte, dass man ihm unter die Erde folgt.'],
      choices: [{ t: ['Into the caves?', 'গুহার ভেতরে?', 'In die Höhlen?'], next: 'caves' }, { t: ['Or into a trap.', 'নাকি ফাঁদে।', 'Oder in eine Falle.'], next: 'trap' }] },
    caves: { who: 'npc', expr: 'happy', t: ['Exactly. Bring a light. The crystals help, but not enough.', 'ঠিক তাই। একটা আলো নেবেন। স্ফটিকগুলো সাহায্য করে, তবে যথেষ্ট না।', 'Genau. Nimm ein Licht mit. Die Kristalle helfen, aber nicht genug.'], next: 'offer' },
    trap: { who: 'npc', expr: 'confused', t: ['A careful explorer! Rare. Still — the clues are carved for readers, not for thieves.', 'সতর্ক অভিযাত্রী! দুর্লভ। তবু — সূত্রগুলো পাঠকের জন্য খোদাই করা, চোরের জন্য নয়।', 'Ein vorsichtiger Entdecker! Selten. Trotzdem — die Hinweise sind für Leser gemeißelt, nicht für Diebe.'], next: 'offer' },
    offer: { who: 'npc', expr: 'neutral', t: ['Go into a cave and read one of the carved clues. Then tell me what it says.', 'কোনো গুহায় ঢুকে একটি খোদাই করা সূত্র পড়ুন। তারপর বলুন, কী লেখা।', 'Geh in eine Höhle und lies einen der gemeißelten Hinweise. Dann erzähl mir, was dort steht.'],
      choices: [{ t: ['I\'ll go.', 'আমি যাব।', 'Ich gehe.'], next: 'end', effect: { accept: 'cc_03', friend: 2 } }, { t: ['Later.', 'পরে।', 'Später.'], next: 'end' }] },
    end: { who: 'npc', expr: 'happy', t: ['And draw me a map! Nobody draws me maps.', 'আর আমাকে একটা মানচিত্র এঁকে দেবেন! কেউ আমাকে মানচিত্র এঁকে দেয় না।', 'Und zeichne mir eine Karte! Niemand zeichnet mir Karten.'] } } },
  { id: 'dlg_04', npc: 'rusty', chapter: 4, title: ['Will it float?', 'এটা কি ভাসবে?', 'Schwimmt das?'], nodes: {
    start: { who: 'npc', expr: 'confused', t: ['Engines I understand. The Storm Wall? That I do not. Calm lane opens, calm lane closes.', 'ইঞ্জিন বুঝি। ঝড়ের প্রাচীর? ওটা বুঝি না। শান্ত পথ খোলে, শান্ত পথ বন্ধ হয়।', 'Motoren verstehe ich. Die Sturmwand? Die nicht. Ruhige Gasse auf, ruhige Gasse zu.'],
      choices: [{ t: ['Is the boat ready?', 'নৌকাটা কি তৈরি?', 'Ist das Boot bereit?'], next: 'boat' }, { t: ['You\'re scared of the sea.', 'আপনি সমুদ্রকে ভয় পান।', 'Du hast Angst vor dem Meer.'], next: 'scared' }] },
    boat: { who: 'npc', expr: 'happy', t: ['Ready as anything on this island. Which is to say: probably.', 'এই দ্বীপের যেকোনো কিছুর মতোই তৈরি। মানে: সম্ভবত।', 'So bereit wie alles auf dieser Insel. Also: wahrscheinlich.'], next: 'offer' },
    scared: { who: 'npc', expr: 'sad', t: ['Scared? I lost a brother to it. Respect is the word.', 'ভয়? এতে আমি এক ভাইকে হারিয়েছি। সম্মান — এটাই সঠিক শব্দ।', 'Angst? Ich habe einen Bruder an es verloren. Respekt ist das Wort.'], next: 'offer' },
    offer: { who: 'npc', expr: 'neutral', t: ['Make a crossing to another island and come back with stories. I\'ll keep the radio on.', 'অন্য একটি দ্বীপে পাড়ি দিন আর গল্প নিয়ে ফিরুন। আমি রেডিও চালু রাখব।', 'Fahr hinüber zu einer anderen Insel und komm mit Geschichten zurück. Ich lasse das Funkgerät an.'],
      choices: [{ t: ['Deal.', 'ঠিক আছে।', 'Abgemacht.'], next: 'end', effect: { accept: 'cc_04', friend: 2 } }, { t: ['Not yet.', 'এখনো না।', 'Noch nicht.'], next: 'end' }] },
    end: { who: 'npc', expr: 'happy', t: ['If the engine coughs, hit it. Gently.', 'ইঞ্জিন কাশলে একটা বাড়ি দেবেন। আলতো করে।', 'Wenn der Motor hustet, gib ihm einen Klaps. Sanft.'] } } },
  { id: 'dlg_05', npc: 'koa', chapter: 5, title: ['No one alone', 'কেউ একা নয়', 'Niemand allein'], nodes: {
    start: { who: 'npc', expr: 'neutral', t: ['Other survivors are out there, in groups and clans. The tide brings people together, if they let it.', 'আরও মানুষ বেঁচে আছে, দলে আর ক্ল্যানে। জোয়ার মানুষকে কাছে আনে, যদি তারা আসতে দেয়।', 'Da draußen gibt es andere Überlebende, in Gruppen und Clans. Die Flut bringt Menschen zusammen, wenn sie es zulassen.'],
      choices: [{ t: ['Should I join a clan?', 'আমার কি কোনো ক্ল্যানে যোগ দেওয়া উচিত?', 'Soll ich einem Clan beitreten?'], next: 'clan' }, { t: ['I trust this camp.', 'আমি এই ক্যাম্পকে বিশ্বাস করি।', 'Ich vertraue diesem Lager.'], next: 'camp' }] },
    clan: { who: 'npc', expr: 'happy', t: ['A clan shares the work and the danger. Choose people, not banners.', 'ক্ল্যান কাজ আর বিপদ ভাগ করে নেয়। পতাকা নয়, মানুষ বেছে নিন।', 'Ein Clan teilt Arbeit und Gefahr. Wähle Menschen, keine Banner.'], next: 'offer' },
    camp: { who: 'npc', expr: 'happy', t: ['Then let them trust you back. Friendship is built one evening at a time.', 'তাহলে তারাও যেন আপনাকে বিশ্বাস করে। বন্ধুত্ব গড়ে ওঠে এক এক সন্ধ্যায়।', 'Dann lass sie dir auch vertrauen. Freundschaft wächst Abend für Abend.'], next: 'offer' },
    offer: { who: 'npc', expr: 'neutral', t: ['Stand with a clan, or earn the friendship of three of us. Either way, you won\'t stand alone.', 'কোনো ক্ল্যানের পাশে দাঁড়ান, অথবা আমাদের তিনজনের বন্ধুত্ব অর্জন করুন। যেভাবেই হোক, আপনি একা থাকবেন না।', 'Steh zu einem Clan oder gewinne die Freundschaft von dreien von uns. So oder so stehst du nicht allein.'],
      choices: [{ t: ['I will.', 'করব।', 'Das werde ich.'], next: 'end', effect: { accept: 'cc_05', friend: 2 } }, { t: ['I need time.', 'আমার সময় দরকার।', 'Ich brauche Zeit.'], next: 'end' }] },
    end: { who: 'npc', expr: 'happy', t: ['The island is listening. It likes that answer.', 'দ্বীপ শুনছে। উত্তরটা তার পছন্দ হয়েছে।', 'Die Insel hört zu. Ihr gefällt diese Antwort.'] } } },
  { id: 'dlg_06', npc: 'mira', chapter: 6, title: ['Buried coins', 'মাটিচাপা মুদ্রা', 'Vergrabene Münzen'], nodes: {
    start: { who: 'npc', expr: 'happy', t: ['Psst! The expedition paid in gold, and some of it never left the islands. Interested?', 'শশশ! অভিযান সোনায় পারিশ্রমিক দিত, আর তার কিছু কখনো দ্বীপ ছাড়েনি। আগ্রহ আছে?', 'Psst! Die Expedition zahlte in Gold, und ein Teil davon hat die Inseln nie verlassen. Interesse?'],
      choices: [{ t: ['Where is it?', 'কোথায় সেটা?', 'Wo ist es?'], next: 'where' }, { t: ['What\'s your cut?', 'আপনার ভাগ কত?', 'Was ist dein Anteil?'], next: 'cut' }] },
    where: { who: 'npc', expr: 'confused', t: ['If I knew, would I be selling shells? Look for carved stones and old maps.', 'জানলে কি আমি ঝিনুক বেচতাম? খোদাই করা পাথর আর পুরোনো মানচিত্র খুঁজুন।', 'Wüsste ich das, würde ich dann Muscheln verkaufen? Such nach gemeißelten Steinen und alten Karten.'], next: 'offer' },
    cut: { who: 'npc', expr: 'happy', t: ['Nothing! Just tell me where you sell it. Business is business.', 'কিছুই না! শুধু বলবেন কোথায় বেচলেন। ব্যবসা তো ব্যবসাই।', 'Nichts! Sag mir nur, wo du es verkaufst. Geschäft ist Geschäft.'], next: 'offer' },
    offer: { who: 'npc', expr: 'neutral', t: ['Dig up one treasure and I\'ll make you something pretty to wear.', 'একটি গুপ্তধন খুঁড়ে বের করুন, আমি আপনার জন্য সুন্দর কিছু বানিয়ে দেব।', 'Grab einen Schatz aus, und ich mache dir etwas Hübsches zum Tragen.'],
      choices: [{ t: ['Get your necklace ready.', 'আপনার মালা তৈরি রাখুন।', 'Mach deine Kette fertig.'], next: 'end', effect: { accept: 'cc_06', friend: 2 } }, { t: ['Another time.', 'অন্য সময়।', 'Ein andermal.'], next: 'end' }] },
    end: { who: 'npc', expr: 'happy', t: ['And bring a shovel. Hands are for counting coins.', 'আর একটা বেলচা নেবেন। হাত তো কয়েন গোনার জন্য।', 'Und nimm eine Schaufel mit. Hände sind zum Münzenzählen da.'] } } },
  { id: 'dlg_07', npc: 'ada', chapter: 7, title: ['Built to last', 'টেকসই নির্মাণ', 'Für die Ewigkeit gebaut'], nodes: {
    start: { who: 'npc', expr: 'confused', t: ['The great storms will test every joint we\'ve nailed. I don\'t like tests I haven\'t prepared for.', 'বড় ঝড় আমাদের লাগানো প্রতিটা জোড়া পরীক্ষা করবে। প্রস্তুতি ছাড়া পরীক্ষা আমার পছন্দ না।', 'Die großen Stürme werden jede Verbindung prüfen, die wir genagelt haben. Ich mag keine Prüfungen, auf die ich nicht vorbereitet bin.'],
      choices: [{ t: ['Then let\'s prepare.', 'তাহলে প্রস্তুতি নিই।', 'Dann bereiten wir uns vor.'], next: 'prep' }, { t: ['Our base is fine.', 'আমাদের ঘাঁটি ঠিক আছে।', 'Unsere Basis ist gut.'], next: 'fine' }] },
    prep: { who: 'npc', expr: 'happy', t: ['Finally someone who listens! Stone over wood, braces over hope.', 'অবশেষে কেউ শোনে! কাঠের বদলে পাথর, আশার বদলে ঠেকনা।', 'Endlich hört jemand zu! Stein statt Holz, Streben statt Hoffnung.'], next: 'offer' },
    fine: { who: 'npc', expr: 'sad', t: ['Fine is what people say right before the roof flies away.', '"ঠিক আছে" — ছাদ উড়ে যাওয়ার ঠিক আগে লোকে এটাই বলে।', 'Gut ist das, was Leute sagen, kurz bevor das Dach wegfliegt.'], next: 'offer' },
    offer: { who: 'npc', expr: 'neutral', t: ['Upgrade three structures and ride out one storm. Then I\'ll sleep at night.', 'তিনটি কাঠামো উন্নত করুন আর একটা ঝড় পার করুন। তাহলে রাতে ঘুমাতে পারব।', 'Verbessere drei Bauwerke und überstehe einen Sturm. Dann schlafe ich nachts.'],
      choices: [{ t: ['On it.', 'এখনই করছি।', 'Bin dabei.'], next: 'end', effect: { accept: 'cc_07', friend: 2 } }, { t: ['Later.', 'পরে।', 'Später.'], next: 'end' }] },
    end: { who: 'npc', expr: 'happy', t: ['Measure twice. Nail once.', 'দুবার মাপুন। একবার পেরেক মারুন।', 'Zweimal messen. Einmal nageln.'] } } },
  { id: 'dlg_08', npc: 'jonas', chapter: 8, title: ['What the sea keeps', 'সমুদ্র যা রেখে দেয়', 'Was das Meer behält'], nodes: {
    start: { who: 'npc', expr: 'surprised', t: ['The Salvagers sank crates when the storms caught them. Their wrecks must still be down there!', 'ঝড়ে ধরা পড়ে স্যালভেজাররা বাক্স ডুবিয়ে দিয়েছিল। তাদের ধ্বংসাবশেষ নিশ্চয়ই এখনো নিচে আছে!', 'Die Bergungsleute versenkten Kisten, als die Stürme sie erwischten. Ihre Wracks müssen noch dort unten sein!'],
      choices: [{ t: ['How deep?', 'কত গভীরে?', 'Wie tief?'], next: 'deep' }, { t: ['What lives down there?', 'নিচে কী থাকে?', 'Was lebt dort unten?'], next: 'life' }] },
    deep: { who: 'npc', expr: 'confused', t: ['Deeper than one breath. Take a mask, a tank if you can.', 'এক নিঃশ্বাসের চেয়ে গভীরে। একটা মাস্ক নেবেন, পারলে একটা ট্যাংক।', 'Tiefer als ein Atemzug. Nimm eine Maske mit, wenn möglich eine Flasche.'], next: 'offer' },
    life: { who: 'npc', expr: 'happy', t: ['Turtles, rays, dolphins — and jellyfish. Don\'t hug the jellyfish.', 'কচ্ছপ, শাপলাপাতা মাছ, ডলফিন — আর জেলিফিশ। জেলিফিশকে জড়িয়ে ধরবেন না।', 'Schildkröten, Rochen, Delfine — und Quallen. Umarme keine Quallen.'], next: 'offer' },
    offer: { who: 'npc', expr: 'neutral', t: ['Find two underwater sites and spot two kinds of sea animals. The sea keeps records too.', 'পানির নিচের দুটি জায়গা খুঁজুন আর দুই ধরনের সামুদ্রিক প্রাণী দেখুন। সমুদ্রও হিসাব রাখে।', 'Finde zwei Unterwasserorte und entdecke zwei Arten von Meerestieren. Auch das Meer führt Buch.'],
      choices: [{ t: ['I\'ll dive.', 'আমি ডুব দেব।', 'Ich tauche.'], next: 'end', effect: { accept: 'cc_08', friend: 2 } }, { t: ['Not now.', 'এখন না।', 'Nicht jetzt.'], next: 'end' }] },
    end: { who: 'npc', expr: 'happy', t: ['Come up slowly. Air first, glory second.', 'ধীরে উঠবেন। আগে বাতাস, পরে গৌরব।', 'Komm langsam hoch. Erst Luft, dann Ruhm.'] } } },
  { id: 'dlg_09', npc: 'rusty', chapter: 9, title: ['The core', 'কোর', 'Der Kern'], nodes: {
    start: { who: 'npc', expr: 'tired', t: ['I haven\'t slept in two days. The core needs parts I haven\'t even named yet.', 'দুদিন ঘুমাইনি। কোরের জন্য এমন যন্ত্রাংশ লাগবে, যার নামও এখনো দিইনি।', 'Ich habe seit zwei Tagen nicht geschlafen. Der Kern braucht Teile, denen ich noch nicht mal Namen gegeben habe.'],
      choices: [{ t: ['Get some rest. I\'ll help.', 'একটু বিশ্রাম নিন। আমি সাহায্য করব।', 'Ruh dich aus. Ich helfe.'], next: 'rest' }, { t: ['Will it work?', 'এটা কাজ করবে?', 'Wird es funktionieren?'], next: 'work' }] },
    rest: { who: 'npc', expr: 'happy', t: ['Rest? Ha. But help — help I accept.', 'বিশ্রাম? হা। তবে সাহায্য — সাহায্য নেব।', 'Ausruhen? Ha. Aber Hilfe — Hilfe nehme ich an.'], next: 'offer' },
    work: { who: 'npc', expr: 'confused', t: ['It has to. That\'s different from "will", but it\'s what we\'ve got.', 'করতেই হবে। "করবে" থেকে আলাদা, তবে এটুকুই আছে।', 'Es muss. Das ist etwas anderes als „wird“, aber mehr haben wir nicht.'], next: 'offer' },
    offer: { who: 'npc', expr: 'neutral', t: ['Finish two expeditions — every one brings back something I can use.', 'দুটি অভিযান শেষ করুন — প্রতিটা থেকেই কাজে লাগার মতো কিছু আসে।', 'Schließe zwei Expeditionen ab — jede bringt etwas mit, das ich gebrauchen kann.'],
      choices: [{ t: ['I\'m on it.', 'করছি।', 'Ich kümmere mich.'], next: 'end', effect: { accept: 'cc_09', friend: 2 } }, { t: ['Give me a day.', 'একটা দিন সময় দিন।', 'Gib mir einen Tag.'], next: 'end' }] },
    end: { who: 'npc', expr: 'happy', t: ['And bring coffee. There is no coffee. Bring it anyway.', 'আর কফি আনবেন। কফি নেই। তবু আনবেন।', 'Und bring Kaffee mit. Es gibt keinen Kaffee. Bring ihn trotzdem.'] } } },
  { id: 'dlg_10', npc: 'tom', chapter: 10, title: ['The hundredth sunrise', 'শততম সূর্যোদয়', 'Der hundertste Sonnenaufgang'], nodes: {
    start: { who: 'npc', expr: 'sad', t: ['Forty years I kept watch, waiting for someone to finish what we broke. I didn\'t think it would be you.', 'চল্লিশ বছর পাহারা দিয়েছি, অপেক্ষা করেছি কেউ এসে আমাদের ভাঙা জিনিস সারাবে। ভাবিনি সে আপনি হবেন।', 'Vierzig Jahre hielt ich Wache und wartete auf jemanden, der vollendet, was wir zerbrochen haben. Ich dachte nicht, dass du es sein würdest.'],
      choices: [{ t: ['We finish it together.', 'আমরা একসাথে শেষ করব।', 'Wir bringen es gemeinsam zu Ende.'], next: 'together' }, { t: ['Why not you?', 'আপনি কেন নন?', 'Warum nicht du?'], next: 'why' }] },
    together: { who: 'npc', expr: 'happy', t: ['Together, then. An old Keeper and a stubborn castaway.', 'তাহলে একসাথে। এক বুড়ো রক্ষক আর এক জেদি জাহাজডুবি।', 'Gemeinsam also. Ein alter Wächter und ein sturer Schiffbrüchiger.'], next: 'offer' },
    why: { who: 'npc', expr: 'tired', t: ['Because my hands shake now. Yours don\'t.', 'কারণ আমার হাত এখন কাঁপে। আপনারটা কাঁপে না।', 'Weil meine Hände jetzt zittern. Deine nicht.'], next: 'offer' },
    offer: { who: 'npc', expr: 'neutral', t: ['Keep the predators back and see three more sunrises. The last nights are the longest.', 'শিকারিদের দূরে রাখুন আর আরও তিনটি সূর্যোদয় দেখুন। শেষ রাতগুলোই সবচেয়ে দীর্ঘ।', 'Halte die Raubtiere fern und erlebe drei weitere Sonnenaufgänge. Die letzten Nächte sind die längsten.'],
      choices: [{ t: ['I won\'t let you down.', 'আপনাকে হতাশ করব না।', 'Ich lasse dich nicht im Stich.'], next: 'end', effect: { accept: 'cc_10', friend: 3 } }, { t: ['I need to prepare.', 'প্রস্তুতি নিতে হবে।', 'Ich muss mich vorbereiten.'], next: 'end' }] },
    end: { who: 'npc', expr: 'happy', t: ['Then go on, kid. The island is watching.', 'তাহলে যান। দ্বীপ দেখছে।', 'Dann geh, Kleiner. Die Insel sieht zu.'] } } },
];

/* common HUD words (compass, key names, NPC roles, tool types) */
Object.assign(LANG_SRC.de, { 'ne': 'NO', 'se': 'SO', 'sw': 'SW', 'nw': 'NW', 'j · journal': 'J · Tagebuch', 'tab': 'Tab', 'esc': 'Esc',
  'farmer': 'Bäuerin', 'builder': 'Baumeister', 'wood collector': 'Holzsammler', 'stone collector': 'Steinsammler', 'cook': 'Koch', 'merchant': 'Händlerin', 'guard': 'Wache', 'repair worker': 'Mechaniker', 'fisher': 'Fischer', 'clan worker': 'Clan-Arbeiter', 'scout': 'Späher', 'guide': 'Führer', 'herbalist': 'Kräuterkundige', 'archivist': 'Archivarin', 'animal caretaker': 'Tierpflegerin',
  'hammer': 'Hammer', 'axe': 'Axt', 'pickaxe': 'Spitzhacke', 'knife': 'Messer', 'hoe': 'Hacke', 'shovel': 'Schaufel', 'getting settled': 'Ankommen', 'washed ashore': 'Angespült', 'the beginning': 'Der Anfang' });
Object.assign(LANG_SRC.bn, { 'ne': 'উ-পূ', 'se': 'দ-পূ', 'sw': 'দ-প', 'nw': 'উ-প', 'j · journal': 'J · জার্নাল',
  'farmer': 'কৃষক', 'builder': 'নির্মাতা', 'wood collector': 'কাঠ সংগ্রাহক', 'stone collector': 'পাথর সংগ্রাহক', 'cook': 'রাঁধুনি', 'merchant': 'বণিক', 'guard': 'প্রহরী', 'repair worker': 'মিস্ত্রি', 'fisher': 'জেলে', 'clan worker': 'ক্ল্যান কর্মী', 'scout': 'স্কাউট', 'guide': 'গাইড', 'herbalist': 'ভেষজবিদ', 'archivist': 'আর্কাইভিস্ট', 'animal caretaker': 'পশু পরিচর্যাকারী',
  'hammer': 'হাতুড়ি', 'axe': 'কুঠার', 'pickaxe': 'গাঁইতি', 'knife': 'ছুরি', 'hoe': 'নিড়ানি', 'shovel': 'বেলচা', 'getting settled': 'থিতু হওয়া', 'washed ashore': 'তীরে ভেসে আসা', 'the beginning': 'শুরু' });
