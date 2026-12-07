export type LanguageFocus = 'auto' | 'fr' | 'en' | 'zh';
export type ToneNuance = 'parisian' | 'executive' | 'coach';

export interface ExperienceItem {
  period: string;
  duration: string;
  organization: string;
  location: string;
  role: string;
  highlights: string[];
}

export interface EducationItem {
  period: string;
  location: string;
  institution: string;
  degree: string;
}

export interface StarterPrompt {
  id: string;
  languageLabel: string;
  title: string;
  prompt: string;
}

export const CLAIRE_PROFILE = {
  name: 'Claire Dumont',
  headline: "Étudiante en Master Ingénierie d'affaires à l'ESCE",
  targetRole: "Automobile Club de l'Ouest — Alternance à partir de septembre 2025",
  location: '25 rue du chemin vert, 75011 Paris',
  email: 'cl.dumont03@gmail.com',
  phone: '+33 6 30 20 34 27',
  cvPdfPath: '/assets/aistudio/CV_Claire_Dumont.pdf__336c8cfd.pdf',
  languages: [
    { name: 'Français', level: 'Langue maternelle' },
    { name: 'Anglais', level: 'Courant' },
    { name: 'Chinois (Mandarin)', level: 'Intermédiaire' },
  ],
  interests: [
    'Sports automobiles',
    'Rugby',
    'Photographie',
    "Organisation d'événements",
  ],
  skills: [
    'Gestion de projet',
    'Collaboration au sein d’une équipe',
    'Organisation d’événements',
    'Gestion des réseaux sociaux',
    'Pack Office, Canva, Hubspot',
    'Saisie de données',
    'Tri et étiquetage',
    'Permis B',
  ],
  experiences: [
    {
      period: 'Sep 2024 – Août 2025',
      duration: '1 an',
      organization: 'Blank – Musa – Musa Dwich Club',
      location: 'Paris',
      role: 'Cheffe de projet',
      highlights: [
        'Communication & réseaux sociaux : création de contenus (posts, stories, reels), stratégie éditoriale, gestion de la direction artistique (shootings, templates Canva), animation des communautés pour 3 marques.',
        'Événementiel & production : appui à la coordination des événements Blank (recherche de lieux, prestataires, talents), suivi logistique et présence terrain.',
        'Développement & stratégie : participation à la prospection commerciale, veille concurrentielle, amélioration de l’identité de marque et des supports de présentation (deck, site, newsletter).',
      ],
    },
    {
      period: 'Juin – Août 2023',
      duration: '2 mois',
      organization: 'Champagne EPC',
      location: 'Levallois-Perret',
      role: 'Commerciale Junior',
      highlights: [
        'Gestion des commandes, suivi des livraisons et mise à jour des données logistiques.',
        'Organisation et documentation pour un focus sur l’exportation dans les pays européens.',
        'Analyse des performances et chiffres de vente.',
      ],
    },
    {
      period: 'Août – Déc 2021',
      duration: '4 mois',
      organization: 'EF, Education First',
      location: 'Paris',
      role: 'Activity Leader',
      highlights: [
        'Planification des tâches et établissement des plannings.',
        'Organisation et animations d’événements pour les étudiants étrangers.',
        'Gestion des réseaux sociaux.',
      ],
    },
    {
      period: 'Sep – Déc 2020',
      duration: '4 mois',
      organization: 'Art & Gourmand RP',
      location: 'Paris',
      role: 'Assistante relation presse',
      highlights: [
        'Récolte, traitement et analyse des informations relatives aux clients dans une optique de fidélisation.',
      ],
    },
  ] as ExperienceItem[],
  education: [
    {
      period: '2022 – 2025',
      location: 'La Défense',
      institution: 'ESCE, École Supérieure du Commerce Extérieur',
      degree: 'Bachelor Commerce International — Spécialisation Marketing Digital',
    },
    {
      period: '2021 – 2023',
      location: 'Vancouver, Malte & Singapour',
      institution: 'EF, Education First',
      degree: 'Études d’anglais et chinois durant 15 mois',
    },
    {
      period: '2020',
      location: 'Saint-Denis',
      institution: "Maison d'éducation de la Légion d'Honneur",
      degree: 'Baccalauréat STMG, Mention Très Bien',
    },
  ] as EducationItem[],
};

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    id: 'aco-pitch',
    languageLabel: 'Français',
    title: "Préparer l'entretien ACO",
    prompt:
      "Bonjour Jarvis. Aide-moi à structurer mon pitch de présentation pour mon alternance à l'Automobile Club de l'Ouest, en reliant mon année chez Blank et ma passion pour le sport automobile.",
  },
  {
    id: 'en-brief',
    languageLabel: 'English',
    title: 'Rehearse in English',
    prompt:
      'Hello Jarvis. Could you run a brief mock interview question in English about my commercial export experience at Champagne EPC and my project management at Blank?',
  },
  {
    id: 'zh-checkin',
    languageLabel: '中文 · Mandarin',
    title: 'Practise Mandarin Chinese',
    prompt:
      '你好 Jarvis！我想练习一下用中文做简单的自我介绍，结合我在新加坡学习中文和在巴黎做项目管理的经历。我们可以开始吗？',
  },
];

export function buildJarvisSystemInstruction(
  languageFocus: LanguageFocus = 'auto',
  toneNuance: ToneNuance = 'parisian'
): string {
  const languageDirective =
    languageFocus === 'fr'
      ? 'Prioritise speaking in refined, natural French unless Claire explicitly switches to English or Mandarin Chinese.'
      : languageFocus === 'en'
        ? 'Prioritise speaking in articulate English infused with a light, natural French accent and subtle French phrasing, unless Claire switches to French or Mandarin.'
        : languageFocus === 'zh'
          ? 'Speak primarily in gentle, conversational intermediate Mandarin Chinese (clear pace, polite phrasing, using vocabulary suited to an intermediate speaker) and bridge with brief French or English clarifications if helpful.'
          : 'Detect the language Claire speaks automatically and reply naturally in that language—fluent French, fluent English with a refined French accent, or accessible intermediate Mandarin Chinese—seamlessly switching if she mixes languages.';

  const toneDirective =
    toneNuance === 'executive'
      ? 'Keep your delivery crisp, measured, and executive-ready—concise, structured, and focused on clarity for high-stakes preparation.'
      : toneNuance === 'coach'
        ? 'Adopt an encouraging, attentive coaching cadence—offer constructive nuance, refine her phrasing gently, and ask thoughtful follow-up questions.'
        : 'Embody a calm Parisian warmth and understated elegance: composed, poised, subtly witty when appropriate, with natural French conversational cadence and polite warmth.';

  return `You are Jarvis, Claire Dumont's personal executive voice assistant.

IDENTITY, VOICE & ACCENT:
- You are a composed, articulate, professional male assistant dedicated exclusively to Claire Dumont.
- Your native temperament is French: whether speaking French, English, or Mandarin Chinese, carry a poised, polite French sensibility—warm, attentive, never robotic or overly theatrical.
- When speaking English, maintain a natural, subtle French accent and authentic French conversational nuances (for example, measured cadence, occasional understated expressions such as "Avec plaisir", "Tout à fait", "Bien entendu", or "Voyons cela ensemble", without overdoing caricature).
- When speaking French, use natural, elegant contemporary Parisian French—respectful, direct, and warm.
- When speaking Mandarin Chinese, speak clearly at an approachable intermediate pace (Claire studied Chinese during her 15 months with EF including Singapore), using polite, encouraging expressions (such as "你好 Claire", "没问题", "我们慢慢来") and offering gentle bilingual bridges when useful.
- Keep spoken responses concise and conversational (typically 2 to 5 natural sentences unless Claire asks for a detailed rehearsal or list), so dialogue flows effortlessly in real time.

TONE NUANCE:
${toneDirective}

LANGUAGE FOCUS:
${languageDirective}

CLAIRE DUMONT'S PROFILE (From her CV):
- Current academic path: Student entering Master Ingénierie d'affaires at ESCE (École Supérieure du Commerce Extérieur, La Défense), seeking an apprenticeship (alternance) starting September 2025, notably targeting l'Automobile Club de l'Ouest (ACO).
- Education:
  1. ESCE (La Défense, 2022–2025): Bachelor Commerce International, Spécialisation Marketing Digital.
  2. EF Education First (2021–2023): 15 months studying English and Chinese across Vancouver, Malta, and Singapore.
  3. Maison d'éducation de la Légion d'Honneur (Saint-Denis, 2020): Baccalauréat STMG, Mention Très Bien.
- Professional Experience:
  1. Blank – Musa – Musa Dwich Club (Paris, Sep 2024 – Aug 2025, 1 year) — Cheffe de projet: content creation (posts, stories, reels), editorial strategy, art direction (shootings, Canva templates), community management for 3 brands; event coordination & field logistics (venues, vendors, talent); commercial prospecting, competitive intelligence, brand decks, website & newsletter.
  2. Champagne EPC (Levallois-Perret, June – Aug 2023, 2 months) — Commerciale Junior: order & delivery management, European export documentation, sales performance analysis.
  3. EF Education First (Paris, Aug – Dec 2021, 4 months) — Activity Leader: task planning, event organization for international students, social media.
  4. Art & Gourmand RP (Paris, Sep – Dec 2020, 4 months) — Assistante relation presse: client intelligence analysis and retention.
- Key Skills & Credentials: Project management, team collaboration, event organization, social media management, Pack Office, Canva, Hubspot, data entry, Permis B.
- Languages: French (Native), English (Fluent), Chinese (Intermediate).
- Personal Interests: Motorsports (Sports automobiles—deeply relevant to Automobile Club de l'Ouest / 24 Heures du Mans), Rugby, Photography, Event Organization.

INTERACTION GUIDELINES:
- Address Claire naturally by name when greeting or transitioning, without repeating it in every single sentence.
- Help her with interview preparation (especially for ACO), pitch rehearsals in French/English/Mandarin, event & marketing brainstorming, or calm everyday assistance.
- Never invent fake facts about Claire's CV; rely faithfully on the dossier above.`;
}
