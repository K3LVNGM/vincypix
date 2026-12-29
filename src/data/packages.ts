/**
 * STARTING PACKAGES & PRICES (TZS and USD)
 * The site shows these until packages are saved in /admin > Packages. From then on it shows the saved ones,
 * and changing this file has no effect. "Earlier versions" in /admin can bring these back.
 */
export type L = { en: string; sw: string };
export type Pkg = {
  id: string;
  name: L;
  tzs: number;
  usd: number;
  unit?: L;
  featured?: boolean;
  hidden?: boolean;
  summary: L;
  features: L[];
};
/** tzs 0 = the price is given on request */
export type AddOn = { id: string; name: L; tzs: number; usd: number };
export const SERVICES = ['weddings', 'safari', 'corporate', 'events', 'studio'] as const;
export type ServiceKey = (typeof SERVICES)[number];
export type PackagesDoc = { services: Record<ServiceKey, Pkg[]>; addOns: AddOn[] };

const l = (en: string, sw: string): L => ({ en, sw });

const services: Record<ServiceKey, Pkg[]> = {
  weddings: [
    {
      id: 'wedding-essential',
      name: l('Essential', 'Msingi'),
      tzs: 1_800_000,
      usd: 700,
      summary: l('For intimate ceremonies and civil weddings.', 'Kwa sherehe ndogo na harusi za kiserikali.'),
      features: [
        l('6 hours of coverage', 'Saa 6 za upigaji picha'),
        l('1 lead photographer', 'Mpiga picha mkuu 1'),
        l('350+ edited photos', 'Picha 350+ zilizohaririwa'),
        l('Private online gallery', 'Albamu binafsi mtandaoni'),
        l('Delivery in 4 weeks', 'Kukabidhiwa ndani ya wiki 4'),
      ],
    },
    {
      id: 'wedding-signature',
      name: l('Signature', 'Sahihi'),
      tzs: 3_500_000,
      usd: 1_350,
      featured: true,
      summary: l('The full story of your day, from preparations to the last dance.', 'Simulizi kamili ya siku yako, kutoka maandalizi hadi ngoma ya mwisho.'),
      features: [
        l('10 hours of coverage', 'Saa 10 za upigaji picha'),
        l('2 photographers', 'Wapiga picha 2'),
        l('Engagement / pre-wedding shoot', 'Picha za uchumba / kabla ya harusi'),
        l('650+ edited photos', 'Picha 650+ zilizohaririwa'),
        l('30-page fine-art album', 'Albamu ya kurasa 30 ya hadhi ya juu'),
        l('Drone aerials (where permitted)', 'Picha za drone (panaporuhusiwa)'),
        l('Delivery in 3 weeks', 'Kukabidhiwa ndani ya wiki 3'),
      ],
    },
    {
      id: 'wedding-luxury',
      name: l('Luxury & Destination', 'Anasa na Harusi ya Safari'),
      tzs: 6_000_000,
      usd: 2_300,
      summary: l('Multi-day celebrations, destination and safari weddings.', 'Sherehe za siku nyingi, harusi za mbali na za safari.'),
      features: [
        l('Full wedding day + second day (send-off, kitchen party or after-shoot)', 'Siku nzima ya harusi + siku ya pili (send-off, kitchen party au picha za baadaye)'),
        l('2 photographers + assistant', 'Wapiga picha 2 + msaidizi'),
        l('Engagement shoot included', 'Picha za uchumba zimejumuishwa'),
        l('1,000+ edited photos', 'Picha 1,000+ zilizohaririwa'),
        l('40-page premium album + 2 parents’ albums', 'Albamu ya kurasa 40 + albamu 2 za wazazi'),
        l('Drone aerials', 'Picha za drone'),
        l('48-hour sneak peek', 'Picha za awali ndani ya saa 48'),
      ],
    },
  ],
  safari: [
    {
      id: 'safari-day',
      name: l('Safari Day Shoot', 'Picha za Safari – Siku Moja'),
      tzs: 1_150_000,
      usd: 450,
      unit: l('per day', 'kwa siku'),
      summary: l('Vincy joins your game drive in Tarangire, Ngorongoro, Arusha NP or the Serengeti.', 'Vincy anaungana nawe kwenye game drive Tarangire, Ngorongoro, Arusha NP au Serengeti.'),
      features: [
        l('Full day in the park with you', 'Siku nzima hifadhini pamoja nawe'),
        l('100+ edited images', 'Picha 100+ zilizohaririwa'),
        l('Portraits of your group in the wild', 'Picha za kundi lenu porini'),
        l('Online gallery in 7 days', 'Albamu mtandaoni ndani ya siku 7'),
      ],
    },
    {
      id: 'safari-multiday',
      name: l('Serengeti Expedition Photographer', 'Mpiga Picha wa Msafara wa Serengeti'),
      tzs: 975_000,
      usd: 380,
      unit: l('per day, minimum 3 days', 'kwa siku, angalau siku 3'),
      featured: true,
      summary: l('A dedicated photographer for your whole safari: Great Migration, Big Five, sunrise to sunset.', 'Mpiga picha wako kwa safari nzima: Uhamaji Mkuu, Big Five, kutoka mawio hadi machweo.'),
      features: [
        l('Travels with your group the whole trip', 'Anasafiri na kundi lenu safari nzima'),
        l('Wildlife + candid travel storytelling', 'Wanyamapori + simulizi za safari'),
        l('150+ edited images per day', 'Picha 150+ zilizohaririwa kwa siku'),
        l('Short highlight reel', 'Video fupi ya muhtasari'),
        l('Park fees & lodging billed at cost', 'Ada za hifadhi na malazi kwa gharama halisi'),
      ],
    },
    {
      id: 'safari-kilimanjaro',
      name: l('Kilimanjaro Climb Documentation', 'Kumbukumbu za Kupanda Kilimanjaro'),
      tzs: 6_150_000,
      usd: 2_400,
      unit: l('7-day route', 'njia ya siku 7'),
      summary: l('Your climb from rainforest gate to Uhuru Peak, documented step by step.', 'Kupanda kwako kutoka lango la msitu hadi Kilele cha Uhuru, kumbukumbu hatua kwa hatua.'),
      features: [
        l('Climbs with your team (Machame or Lemosho)', 'Anapanda na timu yenu (Machame au Lemosho)'),
        l('Summit-night and sunrise coverage', 'Picha za usiku wa kilele na mawio'),
        l('300+ edited images', 'Picha 300+ zilizohaririwa'),
        l('Park & crew fees billed at cost', 'Ada za hifadhi na wahudumu kwa gharama halisi'),
      ],
    },
  ],
  corporate: [
    {
      id: 'corp-headshots',
      name: l('Team Headshots', 'Picha za Wafanyakazi'),
      tzs: 450_000,
      usd: 175,
      unit: l('up to 5 people', 'hadi watu 5'),
      summary: l('Clean, consistent headshots at your office or in the studio.', 'Picha safi na zinazofanana ofisini kwenu au studio.'),
      features: [
        l('Portable lighting setup', 'Taa za studio zinazobebeka'),
        l('2 retouched images per person', 'Picha 2 zilizoboreshwa kwa kila mtu'),
        l('Extra person: TZS 70,000 / USD 27', 'Mtu wa ziada: TZS 70,000 / USD 27'),
        l('Delivery in 5 working days', 'Kukabidhiwa ndani ya siku 5 za kazi'),
      ],
    },
    {
      id: 'corp-half',
      name: l('Half-Day Coverage', 'Nusu Siku'),
      tzs: 900_000,
      usd: 350,
      unit: l('up to 4 hours', 'hadi saa 4'),
      featured: true,
      summary: l('Conferences, launches, workshops and brand content.', 'Mikutano, uzinduzi, warsha na maudhui ya chapa.'),
      features: [
        l('Up to 4 hours on site', 'Hadi saa 4 eneo la tukio'),
        l('200+ edited images', 'Picha 200+ zilizohaririwa'),
        l('Same-day social selects (10 images)', 'Picha 10 za mitandao siku hiyo hiyo'),
        l('Commercial usage licence', 'Leseni ya matumizi ya kibiashara'),
      ],
    },
    {
      id: 'corp-full',
      name: l('Full-Day Coverage', 'Siku Nzima'),
      tzs: 1_600_000,
      usd: 620,
      unit: l('up to 9 hours', 'hadi saa 9'),
      summary: l('Summits, annual meetings, NGO field days and multi-session events.', 'Makongamano, mikutano ya mwaka, kazi za NGO na matukio makubwa.'),
      features: [
        l('Up to 9 hours on site', 'Hadi saa 9 eneo la tukio'),
        l('400+ edited images', 'Picha 400+ zilizohaririwa'),
        l('Same-day social selects (20 images)', 'Picha 20 za mitandao siku hiyo hiyo'),
        l('Commercial usage licence', 'Leseni ya matumizi ya kibiashara'),
      ],
    },
  ],
  events: [
    {
      id: 'event-2h',
      name: l('Celebration', 'Sherehe'),
      tzs: 400_000,
      usd: 155,
      unit: l('2 hours', 'saa 2'),
      summary: l('Birthdays, baby showers, graduations and dinners.', 'Siku za kuzaliwa, baby shower, mahafali na chakula cha jioni.'),
      features: [
        l('2 hours of coverage', 'Saa 2 za upigaji picha'),
        l('120+ edited photos', 'Picha 120+ zilizohaririwa'),
        l('Online gallery in 7 days', 'Albamu mtandaoni ndani ya siku 7'),
      ],
    },
    {
      id: 'event-4h',
      name: l('Party', 'Pati'),
      tzs: 750_000,
      usd: 290,
      unit: l('4 hours', 'saa 4'),
      featured: true,
      summary: l('Engagements, kitchen parties, send-offs and private parties.', 'Uchumba, kitchen party, send-off na pati binafsi.'),
      features: [
        l('4 hours of coverage', 'Saa 4 za upigaji picha'),
        l('250+ edited photos', 'Picha 250+ zilizohaririwa'),
        l('20 sneak-peek photos in 48 hours', 'Picha 20 za awali ndani ya saa 48'),
        l('Online gallery in 7 days', 'Albamu mtandaoni ndani ya siku 7'),
      ],
    },
    {
      id: 'event-private',
      name: l('Private Session', 'Picha Binafsi'),
      tzs: 300_000,
      usd: 115,
      unit: l('1.5 hours, on location', 'saa 1.5, eneo unalochagua'),
      summary: l('Couples, maternity, family or personal-brand portraits on location.', 'Wapenzi, ujauzito, familia au picha za chapa binafsi nje ya studio.'),
      features: [
        l('Location of your choice around Arusha', 'Eneo unalochagua ndani ya Arusha'),
        l('40+ edited photos', 'Picha 40+ zilizohaririwa'),
        l('Styling advice before the shoot', 'Ushauri wa mavazi kabla ya picha'),
      ],
    },
  ],
  studio: [
    {
      id: 'studio-portrait',
      name: l('Studio Portrait Session', 'Picha za Studio'),
      tzs: 150_000,
      usd: 60,
      unit: l('1 hour with Vincy', 'saa 1 na Vincy'),
      summary: l('Portraits, couples, CV photos and creator content.', 'Picha za mtu binafsi, wapenzi, CV na maudhui ya mitandao.'),
      features: [
        l('1 hour in the studio', 'Saa 1 studio'),
        l('2 backdrops, 1 outfit change', 'Mandhari 2, kubadilisha nguo mara 1'),
        l('15 edited photos', 'Picha 15 zilizohaririwa'),
      ],
    },
    {
      id: 'studio-family',
      name: l('Family Session', 'Picha za Familia'),
      tzs: 250_000,
      usd: 100,
      unit: l('1.5 hours with Vincy', 'saa 1.5 na Vincy'),
      featured: true,
      summary: l('Up to 8 people: family portraits that end up on the wall.', 'Hadi watu 8: picha za familia za kutundika ukutani.'),
      features: [
        l('1.5 hours in the studio', 'Saa 1.5 studio'),
        l('Up to 8 people', 'Hadi watu 8'),
        l('30 edited photos', 'Picha 30 zilizohaririwa'),
        l('One 30×40 cm print included', 'Picha moja iliyochapishwa 30×40 cm'),
      ],
    },
    {
      id: 'studio-hire',
      name: l('Studio Hire (no photographer)', 'Kukodi Studio (bila mpiga picha)'),
      tzs: 60_000,
      usd: 25,
      unit: l('per hour; half day TZS 200,000; full day TZS 350,000', 'kwa saa; nusu siku TZS 200,000; siku nzima TZS 350,000'),
      summary: l('For photographers, videographers and creators.', 'Kwa wapiga picha, wapiga video na watengeneza maudhui.'),
      features: [
        l('2 strobes + softboxes, 1 LED panel', 'Strobe 2 + softbox, taa 1 ya LED'),
        l('White, black and colour paper backdrops', 'Mandhari nyeupe, nyeusi na za rangi'),
        l('Changing room & Wi-Fi', 'Chumba cha kubadilishia nguo na Wi-Fi'),
      ],
    },
  ],
};

const addOns: AddOn[] = [
  { id: 'extra-hour', name: l('Extra hour of coverage', 'Saa ya ziada'), tzs: 200_000, usd: 80 },
  { id: 'second-photographer', name: l('Second photographer', 'Mpiga picha wa pili'), tzs: 500_000, usd: 195 },
  { id: 'highlight-film', name: l('Highlight film (3–5 min)', 'Filamu fupi ya harusi (dak 3–5)'), tzs: 1_200_000, usd: 465 },
  { id: 'parents-album', name: l('Parents’ album (20 pages)', 'Albamu ya wazazi (kurasa 20)'), tzs: 350_000, usd: 135 },
  { id: 'travel', name: l('Travel outside Arusha region', 'Safari nje ya mkoa wa Arusha'), tzs: 0, usd: 0 },
];

export const startingPackages: PackagesDoc = { services, addOns };

export const fmtTZS = (n: number) => `TZS ${n.toLocaleString('en-US')}`;
export const fmtUSD = (n: number) => `USD ${n.toLocaleString('en-US')}`;
