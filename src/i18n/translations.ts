import { AppLanguage } from '../types/game';

export interface UiDictionary {
  welcomeTitle: string;
  welcomeSubtitle: string;
  creatorCredit: string;
  profileTitle: string;
  captainLabel: string;
  captainPlaceholder: string;
  languageLabel: string;
  rulesTitle: string;
  rule1: string;
  rule2: string;
  rule3: string;
  createProfileBtn: string;
  saveProfileBtn: string;
  editProfileBtn: string;
  continueCareerBtn: string;
  preDepartureCheckBtn: string;
  hubCareer: string;
  hubMissions: string;
  hubBoat: string;
  hubMap: string;
  hubDepart: string;
  qualityLabel: string;
  qualityEco: string;
  qualityBalanced: string;
  qualityHigh: string;
  restoreJson: string;
  careerRank: string;
  close: string;
  tutorialTitle: string;
  tutorialStep1: string;
  tutorialStep2: string;
  tutorialStep3: string;
  tutorialStep4: string;
  tutorialStep5: string;
  skipTutorial: string;
  nextStep: string;
  finishTutorial: string;
  resumeSeaBtn: string;
  departSeaBtn: string;
  safetyCheckTitle: string;
  delayDepartureBtn: string;
  beginnerAssistLabel: string;
  beginnerAssistDesc: string;
  speedLabel: string;
  headingLabel: string;
  hullLabel: string;
  fuelLabel: string;
  dangerHigh: string;
  dangerWatch: string;
  dangerSafe: string;
  cleanViewToggle: string;
  landscapeHint: string;
  camChase: string;
  camOnboard: string;
  camAerial: string;
}

const FR: UiDictionary = {
  welcomeTitle: 'TÒTINAV — Wout Lanmè Tòti a',
  welcomeSubtitle:
    '« Bienvenue, capitaine ! Préparez votre bateau et partez à la découverte des routes maritimes d’Haïti. »',
  creatorCredit: 'Créé par',
  profileTitle: 'Création du profil de capitaine',
  captainLabel: 'Nom ou pseudonyme du capitaine',
  captainPlaceholder: 'Ex : Capitaine Wadson',
  languageLabel: 'Langue du bord',
  rulesTitle: 'Règles essentielles en mer',
  rule1: 'Vous pilotez directement votre bateau : accélération, freinage, marche arrière et gouvernail.',
  rule2: 'Suivez l’itinéraire maritime vert sur la carte et les bouées pour éviter îles et récifs.',
  rule3: 'Approchez votre port de destination vers le quai : l’accostage et la validation sont automatiques.',
  createProfileBtn: 'Créer mon profil',
  saveProfileBtn: 'Enregistrer mon profil',
  editProfileBtn: 'Modifier mon profil',
  continueCareerBtn: 'Continuer ma carrière',
  preDepartureCheckBtn: 'Contrôle avant départ',
  hubCareer: 'Ma carrière',
  hubMissions: 'Mes missions',
  hubBoat: 'Mon bateau',
  hubMap: 'Carte maritime',
  hubDepart: 'Prendre la mer',
  qualityLabel: 'Qualité',
  qualityEco: 'Économique',
  qualityBalanced: 'Équilibré',
  qualityHigh: 'Élevé',
  restoreJson: 'Restaurer JSON',
  careerRank: 'Carrière de Capitaine',
  close: 'Fermer',
  tutorialTitle: 'Premier Voyage Guidé',
  tutorialStep1: 'Accélérez doucement (Z / W / Flèche Haut ou bouton Accélérer).',
  tutorialStep2: 'Virez à gauche ou à droite (Q / D / Flèches ou joystick gauche).',
  tutorialStep3: 'Testez le freinage progressif (Espace ou bouton Frein).',
  tutorialStep4: 'Ouvrez la Carte maritime pour voir la route sûre autour des récifs.',
  tutorialStep5: 'Suivez la flèche de cap et ralentissez dans la zone d’accostage du port.',
  skipTutorial: 'Passer',
  nextStep: 'Suivant',
  finishTutorial: 'Terminer',
  resumeSeaBtn: 'Reprendre la mer',
  departSeaBtn: 'Partir en mer',
  safetyCheckTitle: 'Contrôle de sécurité avant départ',
  delayDepartureBtn: 'Reporter la traversée (+2h)',
  beginnerAssistLabel: 'Aide débutant',
  beginnerAssistDesc: 'Aide légère à maintenir le cap et éviter le bord des récifs si vous lâchez le gouvernail.',
  speedLabel: 'Vitesse',
  headingLabel: 'Cap',
  hullLabel: 'Coque',
  fuelLabel: 'Carburant',
  dangerHigh: 'Danger',
  dangerWatch: 'Vigilance',
  dangerSafe: 'Sûr',
  cleanViewToggle: 'Vue épurée',
  landscapeHint: 'Astuce : tournez le téléphone en paysage pour un pilotage optimal.',
  camChase: '3e Pers.',
  camOnboard: 'À Bord',
  camAerial: 'Vue aérienne',
};

const HT: UiDictionary = {
  welcomeTitle: 'TÒTINAV — Wout Lanmè Latòti a',
  welcomeSubtitle:
    '« Byenveni, kapitèn ! Prepare bato ou epi pati dekouvri wout maritim peyi d Ayiti yo. »',
  creatorCredit: 'Kreye pa',
  profileTitle: 'Kreye pwofil kapitèn ou',
  captainLabel: 'Non oswa ti non kapitèn nan',
  captainPlaceholder: 'Egz : Kapitèn Wadson',
  languageLabel: 'Lang sou bato a',
  rulesTitle: 'Règ enpòtan sou lanmè a',
  rule1: 'Se ou menm ki dirije bato a : akselere, frennen, fè bak epi vire gouvènay la.',
  rule2: 'Swiv wout maritim vèt la sou kat la ak bouyi yo pou kontoune zile ak resif.',
  rule3: 'Pwoche wafò pò destinasyon w lan : bato a ap ralanti epi akoste poukont li.',
  createProfileBtn: 'Kreye pwofil mwen',
  saveProfileBtn: 'Anrejistre pwofil la',
  editProfileBtn: 'Modifye pwofil mwen',
  continueCareerBtn: 'Kontinye karyè mwen',
  preDepartureCheckBtn: 'Kontwòl anvan depa',
  hubCareer: 'Karyè mwen',
  hubMissions: 'Misyon mwen',
  hubBoat: 'Bato mwen',
  hubMap: 'Kat lanmè a',
  hubDepart: 'Pran lanmè',
  qualityLabel: 'Kalite',
  qualityEco: 'Ekonomik',
  qualityBalanced: 'Ekilibre',
  qualityHigh: 'Segondè',
  restoreJson: 'Retabli JSON',
  careerRank: 'Karyè Kapitèn',
  close: 'Fèmen',
  tutorialTitle: 'Premye Vwayaj Gide',
  tutorialStep1: 'Akselere dousman (Z / W / Flèch Anlè oswa bouton Akselere).',
  tutorialStep2: 'Vire agoch oswa adwat (Q / D / Flèch oswa joystick agoch).',
  tutorialStep3: 'Teste frennaj pwogresif la (Espas oswa bouton Fren).',
  tutorialStep4: 'Louvri Kat lanmè a pou wè wout ki pwoteje kont resif yo.',
  tutorialStep5: 'Swiv flèch direksyon an epi ralanti nan zòn akostaj pò a.',
  skipTutorial: 'Pase',
  nextStep: 'Suivan',
  finishTutorial: 'Fini',
  resumeSeaBtn: 'Retounen sou lanmè',
  departSeaBtn: 'Pran lanmè',
  safetyCheckTitle: 'Kontwòl sekirite anvan depa',
  delayDepartureBtn: 'Ranvwaye travèse a (+2è)',
  beginnerAssistLabel: 'Èd pou débutan',
  beginnerAssistDesc: 'Ti èd pou kenbe direksyon epi evite bò resif yo lè ou pa kenbe gouvènay la.',
  speedLabel: 'Vitès',
  headingLabel: 'Direksyon',
  hullLabel: 'Kòk',
  fuelLabel: 'Gaz',
  dangerHigh: 'Danje',
  dangerWatch: 'Atansyon',
  dangerSafe: 'Kalme',
  cleanViewToggle: 'Vi senp',
  landscapeHint: 'Konsèy : vire telefòn nan an peyizaj pou pi bon kontwòl.',
  camChase: '3e Pès.',
  camOnboard: 'Abò',
  camAerial: 'Vi ayeryen',
};

export function getUiDict(lang?: AppLanguage): UiDictionary {
  return lang === 'ht' ? HT : FR;
}
