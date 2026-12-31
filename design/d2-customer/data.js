/* Smart Cinema · D1 guest screens prototype: demo data (invented, mirrors docs/01 §8). */
window.SC_DATA = (() => {
  const genres = {
    scifi: { fr: 'Science-fiction', ar: 'خيال علمي', en: 'Sci-fi', de: 'Science-Fiction' },
    thriller: { fr: 'Thriller', ar: 'إثارة', en: 'Thriller', de: 'Thriller' },
    drama: { fr: 'Drame', ar: 'دراما', en: 'Drama', de: 'Drama' },
    action: { fr: 'Action', ar: 'أكشن', en: 'Action', de: 'Action' },
    crime: { fr: 'Policier', ar: 'جريمة', en: 'Crime', de: 'Krimi' },
    history: { fr: 'Historique', ar: 'تاريخي', en: 'History', de: 'Historie' },
    adventure: { fr: 'Aventure', ar: 'مغامرة', en: 'Adventure', de: 'Abenteuer' },
    musical: { fr: 'Comédie musicale', ar: 'استعراضي', en: 'Musical', de: 'Musical' },
    romance: { fr: 'Romance', ar: 'رومانسي', en: 'Romance', de: 'Romantik' },
    music: { fr: 'Musique', ar: 'موسيقى', en: 'Music', de: 'Musik' },
    comedy: { fr: 'Comédie', ar: 'كوميديا', en: 'Comedy', de: 'Komödie' },
    fantasy: { fr: 'Fantastique', ar: 'فانتازيا', en: 'Fantasy', de: 'Fantasy' },
    horror: { fr: 'Horreur', ar: 'رعب', en: 'Horror', de: 'Horror' },
    mystery: { fr: 'Mystère', ar: 'غموض', en: 'Mystery', de: 'Mystery' },
    animation: { fr: 'Animation', ar: 'رسوم متحركة', en: 'Animation', de: 'Animation' },
    family: { fr: 'Famille', ar: 'عائلي', en: 'Family', de: 'Familie' }
  };

  const cities = {
    benarous: { fr: 'Ben Arous', ar: 'بن عروس', en: 'Ben Arous', de: 'Ben Arous' },
    ariana: { fr: 'Ariana', ar: 'أريانة', en: 'Ariana', de: 'Ariana' },
    sousse: { fr: 'Sousse', ar: 'سوسة', en: 'Sousse', de: 'Sousse' },
    tunis: { fr: 'Tunis', ar: 'تونس', en: 'Tunis', de: 'Tunis' },
    carthage: { fr: 'Carthage', ar: 'قرطاج', en: 'Carthage', de: 'Karthago' }
  };

  // Screens: [format, room size]. Sizes are defined in app.js (xl, 4dx, l, m, s).
  const cinemas = [
    { slug: 'pathe-azur-city', name: 'Pathé Azur City', city: 'benarous', address: 'Centre Azur City, Route de Naâssen, Ben Arous', prices: 'pathe',
      screens: [['IMAX', 'xl'], ['4DX', '4dx'], ['3D', 'l'], ['3D', 'l'], ['2D', 'm'], ['2D', 'm'], ['2D', 'm'], ['2D', 's']] },
    { slug: 'pathe-tunis-city', name: 'Pathé Tunis City', city: 'ariana', address: 'Tunis City, Cebalat Ben Ammar, Ariana', prices: 'pathe',
      screens: [['IMAX', 'xl'], ['3D', 'l'], ['3D', 'l'], ['2D', 'm'], ['2D', 'm'], ['2D', 's'], ['2D', 's']] },
    { slug: 'pathe-sousse', name: 'Pathé Sousse', city: 'sousse', address: 'Mall of Sousse, Route de Tunis, Sousse', prices: 'pathe',
      screens: [['4DX', '4dx'], ['3D', 'l'], ['3D', 'm'], ['2D', 'm'], ['2D', 'm'], ['2D', 's']] },
    { slug: 'le-colisee', name: 'Le Colisée', city: 'tunis', address: 'Avenue Habib Bourguiba, Tunis', prices: 'small',
      screens: [['2D', 'l']] },
    { slug: 'cine-jamil', name: 'Ciné Jamil', city: 'tunis', address: 'El Menzah 6, Tunis', prices: 'jamil',
      screens: [['3D', 'm'], ['2D', 's']] },
    { slug: 'cine-madart', name: 'Ciné Madart', city: 'carthage', address: 'Carthage Dermech, Carthage', prices: 'small',
      screens: [['2D', 's']] }
  ];

  // [standard, couple] in whole TND, per cinema price list × format.
  const prices = {
    pathe: { '2D': [14, 26], '3D': [17, 32], IMAX: [22, 42], '4DX': [25, 48] },
    jamil: { '2D': [10, 18], '3D': [12, 22] },
    small: { '2D': [8, 15] }
  };

  // pal: generated poster colours; motif: generated poster pattern. soon: days until release.
  const films = [
    { slug: 'dune-part-two', title: 'Dune: Part Two', year: 2024, dir: ['Denis Villeneuve'], cast: ['Timothée Chalamet', 'Zendaya', 'Austin Butler', 'Rebecca Ferguson'], g: ['scifi', 'adventure'], rt: 166, age: '12', rating: 4.6, votes: 1175, pal: ['#E0904A', '#4A1A10'], motif: 'dunes',
      syn: { en: 'Paul Atreides joins the Fremen of the desert planet Arrakis and seeks revenge on those who destroyed his family.', fr: 'Paul Atréides rejoint les Fremen de la planète désertique Arrakis et cherche à venger sa famille.', de: 'Paul Atreides schließt sich den Fremen des Wüstenplaneten Arrakis an und sinnt auf Rache für seine Familie.', ar: 'ينضمّ بول أتريديس إلى الفريمن على كوكب أراكيس الصحراوي ويسعى للانتقام ممّن دمّروا عائلته.' } },
    { slug: 'oppenheimer', title: 'Oppenheimer', year: 2023, dir: ['Christopher Nolan'], cast: ['Cillian Murphy', 'Emily Blunt', 'Robert Downey Jr.', 'Matt Damon'], g: ['drama', 'history'], rt: 180, age: '16', rating: 4.5, votes: 1420, pal: ['#E2733A', '#2A0D05'], motif: 'rays',
      syn: { en: 'The story of the physicist who led the race to build the first atomic bomb, and what it cost him.', fr: "L'histoire du physicien qui a mené la course à la première bombe atomique, et de ce qu'elle lui a coûté.", de: 'Die Geschichte des Physikers, der den Wettlauf um die erste Atombombe anführte, und was es ihn kostete.', ar: 'قصة الفيزيائي الذي قاد السباق لصنع أول قنبلة ذرية، وما كلّفه ذلك.' } },
    { slug: 'inside-out-2', title: 'Inside Out 2', year: 2024, dir: ['Kelsey Mann'], cast: [], g: ['animation', 'family'], rt: 96, age: 'all', rating: 4.5, votes: 830, pal: ['#5AA9E6', '#6B33B0'], motif: 'orb',
      syn: { en: "New emotions move into Riley's head as she becomes a teenager.", fr: 'De nouvelles émotions s’installent dans la tête de Riley, qui devient adolescente.', de: 'Neue Emotionen ziehen in Rileys Kopf ein, als sie zur Teenagerin wird.', ar: 'مشاعر جديدة تنتقل إلى رأس رايلي مع دخولها سنّ المراهقة.' } },
    { slug: 'barbie', title: 'Barbie', year: 2023, dir: ['Greta Gerwig'], cast: ['Margot Robbie', 'Ryan Gosling', 'America Ferrera'], g: ['comedy', 'fantasy'], rt: 114, age: '12', rating: 4.0, votes: 1320, pal: ['#F06BA8', '#7A1450'], motif: 'arch',
      syn: { en: 'Barbie leaves her perfect pink world for the real one and starts asking big questions.', fr: 'Barbie quitte son monde rose et parfait pour le monde réel et commence à se poser de grandes questions.', de: 'Barbie verlässt ihre perfekte rosa Welt für die echte und beginnt, große Fragen zu stellen.', ar: 'تغادر باربي عالمها الوردي المثالي إلى العالم الحقيقي وتبدأ في طرح أسئلة كبيرة.' } },
    { slug: 'top-gun-maverick', title: 'Top Gun: Maverick', year: 2022, dir: ['Joseph Kosinski'], cast: ['Tom Cruise', 'Miles Teller', 'Jennifer Connelly'], g: ['action'], rt: 131, age: '12', rating: 4.5, votes: 1080, pal: ['#E8A04C', '#22313F'], motif: 'waves',
      syn: { en: 'A veteran test pilot returns to train a group of young pilots for a dangerous mission.', fr: "Un pilote d'essai chevronné revient former de jeunes pilotes pour une mission périlleuse.", de: 'Ein erfahrener Testpilot kehrt zurück, um junge Piloten für eine gefährliche Mission auszubilden.', ar: 'طيّار اختبار مخضرم يعود لتدريب مجموعة من الطيّارين الشباب على مهمة خطيرة.' } },
    { slug: 'spider-verse', title: 'Spider-Man: Across the Spider-Verse', year: 2023, dir: ['Joaquim Dos Santos', 'Kemp Powers', 'Justin K. Thompson'], cast: [], g: ['animation', 'action'], rt: 140, age: 'all', rating: 4.7, votes: 940, pal: ['#E8344A', '#1A1A5E'], motif: 'diamond',
      syn: { en: 'Miles Morales is catapulted across the multiverse and meets a team of Spider-People.', fr: 'Miles Morales est propulsé à travers le multivers et rencontre une équipe de Spider-héros.', de: 'Miles Morales wird quer durchs Multiversum geschleudert und trifft auf ein Team von Spider-Helden.', ar: 'يُقذف مايلز موراليس عبر الأكوان المتعددة ويلتقي فريقاً من أبطال العنكبوت.' } },
    { slug: 'interstellar', title: 'Interstellar', year: 2014, dir: ['Christopher Nolan'], cast: ['Matthew McConaughey', 'Anne Hathaway', 'Jessica Chastain'], g: ['scifi', 'drama'], rt: 169, age: '12', rating: 4.8, votes: 2210, pal: ['#C9A66B', '#1A1410'], motif: 'orb',
      syn: { en: 'With Earth failing, a pilot leads a crew through a wormhole to find humanity a new home.', fr: "Alors que la Terre se meurt, un pilote guide un équipage à travers un trou de ver pour trouver un nouveau foyer à l'humanité.", de: 'Die Erde stirbt, und ein Pilot führt eine Crew durch ein Wurmloch, um eine neue Heimat für die Menschheit zu finden.', ar: 'مع احتضار الأرض، يقود طيّار طاقماً عبر ثقب دودي بحثاً عن موطن جديد للبشرية.' } },
    { slug: 'knives-out', title: 'Knives Out', year: 2019, dir: ['Rian Johnson'], cast: ['Daniel Craig', 'Ana de Armas', 'Chris Evans'], g: ['mystery', 'comedy'], rt: 130, age: '12', rating: 4.3, votes: 870, pal: ['#8C2F39', '#1C0A0D'], motif: 'diamond',
      syn: { en: 'A detective investigates the death of a wealthy crime novelist and his very suspicious family.', fr: "Un détective enquête sur la mort d'un riche auteur de romans policiers et sur sa famille très suspecte.", de: 'Ein Detektiv ermittelt im Tod eines reichen Krimiautors und seiner höchst verdächtigen Familie.', ar: 'محقق يحقق في وفاة روائي ثري لقصص الجريمة وفي عائلته المريبة.' } },
    { slug: 'inception', title: 'Inception', year: 2010, dir: ['Christopher Nolan'], cast: ['Leonardo DiCaprio', 'Joseph Gordon-Levitt', 'Elliot Page'], g: ['scifi', 'thriller'], rt: 148, age: '12', rating: 4.7, votes: 1834, pal: ['#2B3A55', '#0E1420'], motif: 'grid',
      syn: { en: 'A thief who steals secrets from dreams is offered one last job: planting an idea instead.', fr: 'Un voleur qui dérobe des secrets dans les rêves se voit proposer une dernière mission : implanter une idée.', de: 'Ein Dieb, der Geheimnisse aus Träumen stiehlt, bekommt einen letzten Auftrag: Er soll eine Idee einpflanzen.', ar: 'لصّ يسرق الأسرار من الأحلام يُعرض عليه عمل أخير: زرع فكرة بدل سرقتها.' } },
    { slug: 'the-dark-knight', title: 'The Dark Knight', year: 2008, dir: ['Christopher Nolan'], cast: ['Christian Bale', 'Heath Ledger', 'Aaron Eckhart'], g: ['action', 'crime'], rt: 152, age: '12', rating: 4.8, votes: 1960, pal: ['#1F2933', '#06080A'], motif: 'bars',
      syn: { en: 'Batman faces the Joker, a criminal who wants to plunge Gotham into chaos.', fr: 'Batman affronte le Joker, un criminel décidé à plonger Gotham dans le chaos.', de: 'Batman stellt sich dem Joker, einem Verbrecher, der Gotham ins Chaos stürzen will.', ar: 'يواجه باتمان الجوكر، المجرم الذي يريد إغراق غوثام في الفوضى.' } },
    { slug: 'coco', title: 'Coco', year: 2017, dir: ['Lee Unkrich'], cast: [], g: ['animation', 'family'], rt: 105, age: 'all', rating: 4.7, votes: 1010, pal: ['#F28A3A', '#5A1F6B'], motif: 'orb',
      syn: { en: "A boy who dreams of music crosses into the Land of the Dead to uncover his family's history.", fr: "Un garçon qui rêve de musique passe au pays des morts pour découvrir l'histoire de sa famille.", de: 'Ein Junge, der von Musik träumt, gelangt ins Reich der Toten und entdeckt die Geschichte seiner Familie.', ar: 'صبي يحلم بالموسيقى يعبر إلى عالم الأموات ليكشف تاريخ عائلته.' } },
    { slug: 'everything-everywhere', title: 'Everything Everywhere All at Once', year: 2022, dir: ['Daniel Kwan', 'Daniel Scheinert'], cast: ['Michelle Yeoh', 'Ke Huy Quan', 'Jamie Lee Curtis'], g: ['scifi', 'comedy'], rt: 139, age: '12', rating: 4.3, votes: 690, pal: ['#3BC0B4', '#2D1B4E'], motif: 'orb',
      syn: { en: 'A laundromat owner discovers she must connect with versions of herself across the multiverse.', fr: "La gérante d'une laverie découvre qu'elle doit se connecter à d'autres versions d'elle-même à travers le multivers.", de: 'Eine Waschsalonbesitzerin muss sich mit anderen Versionen ihrer selbst im Multiversum verbinden.', ar: 'صاحبة مغسلة تكتشف أن عليها التواصل مع نسخ أخرى من نفسها عبر الأكوان المتعددة.' } },
    { slug: 'the-matrix', title: 'The Matrix', year: 1999, dir: ['The Wachowskis'], cast: ['Keanu Reeves', 'Laurence Fishburne', 'Carrie-Anne Moss'], g: ['scifi', 'action'], rt: 136, age: '16', rating: 4.6, votes: 1650, pal: ['#1F7A3A', '#030A05'], motif: 'grid',
      syn: { en: 'A hacker learns that the world he knows is a simulation and joins the fight to free humanity.', fr: "Un hacker découvre que le monde qu'il connaît est une simulation et rejoint le combat pour libérer l'humanité.", de: 'Ein Hacker erfährt, dass seine Welt eine Simulation ist, und kämpft für die Befreiung der Menschheit.', ar: 'قرصان حاسوب يكتشف أن العالم الذي يعرفه محاكاة، فينضمّ إلى معركة تحرير البشرية.' } },
    { slug: 'la-la-land', title: 'La La Land', year: 2016, dir: ['Damien Chazelle'], cast: ['Ryan Gosling', 'Emma Stone', 'John Legend'], g: ['musical', 'romance'], rt: 128, age: 'all', rating: 4.3, votes: 980, pal: ['#5B3F99', '#E0884A'], motif: 'arch',
      syn: { en: 'A jazz pianist and an aspiring actress fall in love in Los Angeles while chasing their dreams.', fr: 'Un pianiste de jazz et une actrice en devenir tombent amoureux à Los Angeles en poursuivant leurs rêves.', de: 'Ein Jazzpianist und eine angehende Schauspielerin verlieben sich in Los Angeles, während sie ihren Träumen nachjagen.', ar: 'عازف بيانو جاز وممثلة طموحة يقعان في الحب في لوس أنجلوس وهما يطاردان أحلامهما.' } },
    { slug: 'whiplash', title: 'Whiplash', year: 2014, dir: ['Damien Chazelle'], cast: ['Miles Teller', 'J.K. Simmons'], g: ['drama', 'music'], rt: 106, age: '12', rating: 4.6, votes: 760, pal: ['#F0B429', '#1A1205'], motif: 'bars',
      syn: { en: 'A young drummer at a top music school is pushed to his limits by a ruthless teacher.', fr: "Un jeune batteur d'un grand conservatoire est poussé à bout par un professeur impitoyable.", de: 'Ein junger Schlagzeuger an einer Elite-Musikschule wird von einem gnadenlosen Lehrer an seine Grenzen getrieben.', ar: 'عازف طبول شاب في معهد موسيقي مرموق يدفعه أستاذ قاسٍ إلى أقصى حدوده.' } },
    { slug: 'get-out', title: 'Get Out', year: 2017, dir: ['Jordan Peele'], cast: ['Daniel Kaluuya', 'Allison Williams'], g: ['horror', 'mystery'], rt: 104, age: '16', rating: 4.2, votes: 640, pal: ['#3E5C3A', '#0B120A'], motif: 'orb',
      syn: { en: "A young man's weekend visit to his girlfriend's family turns into a nightmare.", fr: "Le week-end d'un jeune homme chez la famille de sa petite amie vire au cauchemar.", de: 'Der Wochenendbesuch eines jungen Mannes bei der Familie seiner Freundin wird zum Albtraum.', ar: 'زيارة شاب لعائلة صديقته في عطلة نهاية الأسبوع تتحوّل إلى كابوس.' } },
    { slug: 'a-quiet-place', title: 'A Quiet Place', year: 2018, dir: ['John Krasinski'], cast: ['Emily Blunt', 'John Krasinski', 'Millicent Simmonds'], g: ['horror', 'scifi'], rt: 90, age: '12', rating: 4.1, votes: 720, pal: ['#6E7B5A', '#141812'], motif: 'waves',
      syn: { en: 'A family survives in silence in a world hunted by creatures that track every sound.', fr: 'Une famille survit en silence dans un monde traqué par des créatures qui chassent au moindre bruit.', de: 'Eine Familie überlebt in völliger Stille in einer Welt voller Kreaturen, die jedes Geräusch jagen.', ar: 'عائلة تعيش في صمت تام في عالم تطارده مخلوقات تتعقّب كل صوت.' } },
    { slug: 'shawshank-redemption', title: 'The Shawshank Redemption', year: 1994, dir: ['Frank Darabont'], cast: ['Tim Robbins', 'Morgan Freeman'], g: ['drama'], rt: 142, age: '16', rating: 4.9, votes: 2390, pal: ['#4A6A7A', '#14202A'], motif: 'rays',
      syn: { en: 'Two prisoners form a lasting friendship over decades behind bars.', fr: 'Deux détenus nouent une amitié indéfectible au fil de décennies derrière les barreaux.', de: 'Zwei Häftlinge schließen über Jahrzehnte hinter Gittern eine tiefe Freundschaft.', ar: 'سجينان تجمعهما صداقة متينة على مدى عقود خلف القضبان.' } },
    { slug: 'pulp-fiction', title: 'Pulp Fiction', year: 1994, dir: ['Quentin Tarantino'], cast: ['John Travolta', 'Uma Thurman', 'Samuel L. Jackson'], g: ['crime'], rt: 154, age: '18', rating: 4.6, votes: 1510, pal: ['#D9A31A', '#3A0A0A'], motif: 'diamond', soon: 16,
      syn: { en: "Hitmen, a boxer and a gangster's wife cross paths in interlocking Los Angeles crime stories.", fr: 'Tueurs à gages, boxeur et femme de gangster se croisent dans des histoires de crime entremêlées à Los Angeles.', de: 'Auftragskiller, ein Boxer und die Frau eines Gangsters kreuzen sich in verschachtelten Kriminalgeschichten in Los Angeles.', ar: 'قتلة مأجورون وملاكم وزوجة رجل عصابات تتقاطع طرقهم في قصص جريمة متشابكة في لوس أنجلوس.' } },
    { slug: 'jurassic-park', title: 'Jurassic Park', year: 1993, dir: ['Steven Spielberg'], cast: ['Sam Neill', 'Laura Dern', 'Jeff Goldblum'], g: ['adventure', 'scifi'], rt: 127, age: '12', rating: 4.4, votes: 1240, pal: ['#C8502A', '#1E2416'], motif: 'rays', soon: 18,
      syn: { en: 'A theme park of cloned dinosaurs breaks down during a preview visit.', fr: "Un parc d'attractions peuplé de dinosaures clonés tombe en panne lors d'une visite d'essai.", de: 'Ein Freizeitpark mit geklonten Dinosauriern gerät bei einem Probebesuch außer Kontrolle.', ar: 'حديقة ملاهٍ لديناصورات مستنسخة تخرج عن السيطرة أثناء زيارة تجريبية.' } },
    { slug: 'back-to-the-future', title: 'Back to the Future', year: 1985, dir: ['Robert Zemeckis'], cast: ['Michael J. Fox', 'Christopher Lloyd', 'Lea Thompson'], g: ['scifi', 'comedy'], rt: 116, age: 'all', rating: 4.7, votes: 1530, pal: ['#F26B1D', '#2A0F3A'], motif: 'waves', soon: 23,
      syn: { en: 'A teenager is sent back to 1955 in a time-travelling car and must make sure his parents fall in love.', fr: "Un adolescent est propulsé en 1955 à bord d'une voiture à voyager dans le temps et doit s'assurer que ses parents tombent amoureux.", de: 'Ein Teenager landet mit einem Zeitreise-Auto im Jahr 1955 und muss dafür sorgen, dass sich seine Eltern verlieben.', ar: 'مراهق يعود إلى عام 1955 في سيارة تسافر عبر الزمن وعليه أن يضمن وقوع والديه في الحب.' } },
    { slug: 'the-social-network', title: 'The Social Network', year: 2010, dir: ['David Fincher'], cast: ['Jesse Eisenberg', 'Andrew Garfield', 'Justin Timberlake'], g: ['drama'], rt: 120, age: '12', rating: 4.2, votes: 610, pal: ['#3B5998', '#0F1626'], motif: 'grid', soon: 30,
      syn: { en: 'The founding of Facebook and the friendships it broke along the way.', fr: 'La création de Facebook et les amitiés brisées en chemin.', de: 'Die Gründung von Facebook und die Freundschaften, die dabei zerbrachen.', ar: 'قصة تأسيس فيسبوك والصداقات التي تحطّمت في الطريق.' } },
    { slug: 'forrest-gump', title: 'Forrest Gump', year: 1994, dir: ['Robert Zemeckis'], cast: ['Tom Hanks', 'Robin Wright', 'Gary Sinise'], g: ['drama', 'romance'], rt: 142, age: 'all', rating: 4.7, votes: 1890, pal: ['#7FA8CC', '#2C3E50'], motif: 'orb', soon: 37,
      syn: { en: 'A kind-hearted man from Alabama finds himself at the centre of decades of American history.', fr: "Un homme au grand cœur venu d'Alabama se retrouve au cœur de décennies d'histoire américaine.", de: 'Ein gutherziger Mann aus Alabama gerät mitten in Jahrzehnte amerikanischer Geschichte.', ar: 'رجل طيّب القلب من ألاباما يجد نفسه في قلب عقود من التاريخ الأمريكي.' } },
    { slug: 'the-godfather', title: 'The Godfather', year: 1972, dir: ['Francis Ford Coppola'], cast: ['Marlon Brando', 'Al Pacino', 'James Caan'], g: ['crime', 'drama'], rt: 175, age: '16', rating: 4.9, votes: 2080, pal: ['#3A2A30', '#050304'], motif: 'arch', soon: 44,
      syn: { en: 'The ageing head of a crime family hands control of his empire to his reluctant son.', fr: "Le chef vieillissant d'une famille mafieuse transmet son empire à son fils réticent.", de: 'Das alternde Oberhaupt einer Mafiafamilie übergibt sein Imperium an seinen widerwilligen Sohn.', ar: 'زعيم عائلة مافيا متقدّم في السن يسلّم إمبراطوريته إلى ابنه المتردد.' } }
  ];
  films.forEach((f, i) => { f.i = i; f.status = f.soon ? 'soon' : 'now'; });

  return { genres, cities, cinemas, prices, films, featured: 'dune-part-two' };
})();
