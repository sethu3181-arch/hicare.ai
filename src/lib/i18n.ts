export type LanguageCode = 'en' | 'es' | 'hi' | 'ta' | 'te' | 'fr' | 'ar' | 'zh';

export interface LanguageOption {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  speechLocale: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', speechLocale: 'en-US', dir: 'ltr' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', speechLocale: 'es-ES', dir: 'ltr' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', speechLocale: 'hi-IN', dir: 'ltr' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', speechLocale: 'ta-IN', dir: 'ltr' },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', speechLocale: 'te-IN', dir: 'ltr' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', speechLocale: 'fr-FR', dir: 'ltr' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', speechLocale: 'ar-SA', dir: 'rtl' },
  { code: 'zh', nativeName: '中文', englishName: 'Chinese', speechLocale: 'zh-CN', dir: 'ltr' },
];

export interface UiDictionary {
  appName: string;
  appTagline: string;
  welcome: string;
  patientIdLabel: string;
  searchPlaceholder: string;
  noSearchMatches: string;
  speakToSearch: string;
  speakQuestion: string;
  stopListening: string;
  listeningNow: string;
  listenAloud: string;
  stopReading: string;
  voiceNotSupported: string;
  notificationsTitle: string;
  unread: string;
  markAllRead: string;
  noNotifications: string;
  emergencyButton: string;
  languageLabel: string;
  // Navigation
  navDashboard: string;
  navProfile: string;
  navSmartwatch: string;
  navAgent: string;
  navReports: string;
  navNutrition: string;
  navAppointments: string;
  navMedicines: string;
  navBills: string;
  navEmergency: string;
  navHistory: string;
  navSettings: string;
  // Auth
  authSubtitle: string;
  authTitle: string;
  authDesc: string;
  authCard1Title: string;
  authCard1Desc: string;
  authCard2Title: string;
  authCard2Desc: string;
  authCard3Title: string;
  authCard3Desc: string;
  authSignInButton: string;
  authSigningIn: string;
  authFooterNote: string;
  authCoreWaiting: string;
  // Dashboard
  heartBeatTitle: string;
  oxygenLevelTitle: string;
  dailyStepsTitle: string;
  sleepHoursTitle: string;
  upcomingVisitsTitle: string;
  activeMedicinesTitle: string;
  myReportsTitle: string;
  billsToPayTitle: string;
  recentAlertsTitle: string;
  healthTipsTitle: string;
  heartTrendTitle: string;
  heartTrendSubtitle: string;
  oxygenTrendTitle: string;
  oxygenTrendSubtitle: string;
  askHelperButton: string;
  openHelperButton: string;
  uploadReportButton: string;
  foodGuideButton: string;
  statusNormal: string;
  statusOutside: string;
  statusCheckDoctor: string;
  statusNoReading: string;
  noAlertsMsg: string;
  noActiveWatch: string;
  coreActiveLabel: string;
  coreAlertLabel: string;
  defaultInsightMsg: string;
  // Reminder modal
  reminderHeader: string;
  reminderMissedHeader: string;
  reminderStopSound: string;
  reminderDoseLabel: string;
  reminderTimeLabel: string;
  reminderMissedNote: string;
  reminderConfirmNote: string;
  reminderTookIt: string;
  reminderDidNotTake: string;
  reminderDismiss: string;
  // AI Helper
  agentTitle: string;
  agentSubtitle: string;
  agentContextTitle: string;
  agentContextDesc: string;
  agentQuickQuestions: string;
  agentEmptyTitle: string;
  agentEmptyDesc: string;
  agentInputPlaceholder: string;
  agentSend: string;
  agentThinking: string;
  agentPrompt1: string;
  agentPrompt2: string;
  agentPrompt3: string;
  agentPrompt4: string;
  // Emergency
  emergencyTitle: string;
  emergencyBannerText: string;
  callEmergency: string;
  callContact: string;
  describeHowYouFeel: string;
  symptomPlaceholder: string;
  cityInputLabel: string;
  findNearbyHospitals: string;
  searchByArea: string;
  summaryForDoctor: string;
  copySummary: string;
  copied: string;
  nearbyHospitalsTitle: string;
  openInMaps: string;
  tapToCall: string;
  phoneNotListed: string;
  // Appointments & Clinic Finder
  doctorNameOptional: string;
  clinicPhoneLabel: string;
  clinicPhonePlaceholder: string;
  callClinicHelpTitle: string;
  callClinicHelpDesc: string;
  findClinicsNearMe: string;
  searchClinicsByArea: string;
  useThisClinic: string;
  whatHelpNeeded: string;
  // Section headers
  profileTitle: string;
  profileSubtitle: string;
  saveChanges: string;
  smartwatchTitle: string;
  smartwatchSubtitle: string;
  reportsTitle: string;
  reportsSubtitle: string;
  reportsUploadBtn: string;
  reportsCloseUpload: string;
  reportsSearchPlaceholder: string;
  nutritionTitle: string;
  nutritionSubtitle: string;
  nutritionGenerateBtn: string;
  medicinesTitle: string;
  medicinesSubtitle: string;
  appointmentsTitle: string;
  appointmentsSubtitle: string;
  billsTitle: string;
  billsSubtitle: string;
  historyTitle: string;
  historySubtitle: string;
  settingsTitle: string;
  settingsSubtitle: string;
  signOutBtn: string;
  testChimeBtn: string;
}

const en: UiDictionary = {
  appName: 'HealthCare AI',
  appTagline: 'Your Personal Health Helper',
  welcome: 'Hello',
  patientIdLabel: 'Your ID',
  searchPlaceholder: 'Type or tap mic to search reports, medicines, visits...',
  noSearchMatches: 'Nothing matched that search.',
  speakToSearch: 'Search by voice',
  speakQuestion: 'Speak question',
  stopListening: 'Stop mic',
  listeningNow: 'Listening... speak clearly now',
  listenAloud: 'Listen',
  stopReading: 'Stop voice',
  voiceNotSupported: 'Voice typing is not supported in this browser. Try Chrome or Edge.',
  notificationsTitle: 'Updates & Reminders',
  unread: 'new',
  markAllRead: 'Mark all seen',
  noNotifications: 'No new updates right now. Alerts about medicines, reports, and your watch appear here.',
  emergencyButton: 'Urgent Help',
  languageLabel: 'Language',
  navDashboard: 'Home',
  navProfile: 'My Health Details',
  navSmartwatch: 'Watch & Health Tracker',
  navAgent: 'Ask Health Helper',
  navReports: 'My Test Reports',
  navNutrition: 'Healthy Food Guide',
  navAppointments: 'Doctor Visits',
  navMedicines: 'My Medicines',
  navBills: 'Bills & Receipts',
  navEmergency: 'Urgent Help',
  navHistory: 'Past Health Records',
  navSettings: 'Settings & Sound',
  authSubtitle: 'HealthCare AI · Easy Personal Health Helper',
  authTitle: 'Your Simple Daily Health Companion',
  authDesc: 'Keep your health reports, medicine alarms, doctor visits, and smartwatch numbers in one safe, easy-to-read place.',
  authCard1Title: 'Watch & Readings',
  authCard1Desc: 'See your heartbeat, oxygen level, and daily steps clearly',
  authCard2Title: 'Simple Report Help',
  authCard2Desc: 'Upload lab papers and get easy everyday explanations',
  authCard3Title: 'Safe & Private',
  authCard3Desc: 'Your personal health records stay locked to your account',
  authSignInButton: 'Sign in with Google to Start',
  authSigningIn: 'Signing you in...',
  authFooterNote: 'Safe sign-in · Your personal Health ID is created for you',
  authCoreWaiting: 'Ready for you to sign in',
  heartBeatTitle: 'Heart Beat',
  oxygenLevelTitle: 'Oxygen Level',
  dailyStepsTitle: 'Daily Steps',
  sleepHoursTitle: 'Sleep Time',
  upcomingVisitsTitle: 'Next Doctor Visits',
  activeMedicinesTitle: 'Current Medicines',
  myReportsTitle: 'My Test Reports',
  billsToPayTitle: 'Unpaid Bills',
  recentAlertsTitle: 'Important Notices',
  healthTipsTitle: 'Health Tips for You',
  heartTrendTitle: 'Heart Beat Over Time',
  heartTrendSubtitle: 'Readings from your watch or meter',
  oxygenTrendTitle: 'Oxygen Level Over Time',
  oxygenTrendSubtitle: 'Recent oxygen readings (%)',
  askHelperButton: 'Ask Helper',
  openHelperButton: 'Talk to Health Helper',
  uploadReportButton: 'Add Test Report',
  foodGuideButton: 'Food Guide',
  statusNormal: 'Looks normal',
  statusOutside: 'A little outside usual range',
  statusCheckDoctor: 'Please check with a doctor',
  statusNoReading: 'No reading added yet',
  noAlertsMsg: 'Everything looks calm right now. No urgent notices.',
  noActiveWatch: 'No watch connected',
  coreActiveLabel: 'Health Helper Ready',
  coreAlertLabel: 'Important Notice · Please Check',
  defaultInsightMsg: 'Connect your watch or add a lab report so Health Helper can share simple tips based on your records.',
  reminderHeader: 'Time for Your Medicine',
  reminderMissedHeader: 'Missed Medicine Notice',
  reminderStopSound: 'Stop Sound',
  reminderDoseLabel: 'Amount',
  reminderTimeLabel: 'Time',
  reminderMissedNote: 'You did not tap a button within 5 minutes, so we marked this dose as missed in your log.',
  reminderConfirmNote: 'Please tap one of the buttons below after taking your medicine.',
  reminderTookIt: 'Yes, I Took It',
  reminderDidNotTake: 'No, I Skipped It',
  reminderDismiss: 'Close',
  agentTitle: 'Ask Health Helper',
  agentSubtitle: 'Friendly answers in simple words using your own health records · Always double-check with your doctor',
  agentContextTitle: 'Your Saved Records',
  agentContextDesc: 'Health Helper reads your details, watch numbers, test reports, medicines, and food guide before answering.',
  agentQuickQuestions: 'Easy Questions to Tap',
  agentEmptyTitle: 'Ask anything about your health',
  agentEmptyDesc: 'You can speak using the microphone or type below to ask about test results, medicines, or foods.',
  agentInputPlaceholder: 'Type or tap the mic to ask a question...',
  agentSend: 'Ask',
  agentThinking: 'Checking your health records and preparing a simple answer...',
  agentPrompt1: 'Please explain my latest test reports and medicines in simple words.',
  agentPrompt2: 'Are my recent heart beat and oxygen numbers okay for my age?',
  agentPrompt3: 'What healthy foods should I eat this week based on my test results?',
  agentPrompt4: 'Is coconut water good for me if my blood count is low?',
  emergencyTitle: 'Urgent Help — Important Safety Notice',
  emergencyBannerText: 'If you have chest pain, trouble breathing, sudden weakness, heavy bleeding, or feel faint, call emergency services right away (108 in India, 911 in US/Canada, 112 in Europe). This app cannot call an ambulance for you automatically.',
  callEmergency: 'Call Emergency Helpline',
  callContact: 'Call Family Contact',
  describeHowYouFeel: 'Tell Us How You Feel',
  symptomPlaceholder: 'Type or tap the microphone to describe what hurts or feels wrong...',
  cityInputLabel: 'Or type your city or neighborhood',
  findNearbyHospitals: 'Use My Location to Find Hospitals',
  searchByArea: 'Search This Area',
  summaryForDoctor: 'Health Summary to Show the Doctor',
  copySummary: 'Copy Details',
  copied: 'Copied!',
  nearbyHospitalsTitle: 'Hospitals & Urgent Clinics Nearby',
  openInMaps: 'Open directions in Maps',
  tapToCall: 'Tap to Call',
  phoneNotListed: 'Phone not listed here — tap Maps to view number',
  doctorNameOptional: 'Doctor Name (Leave blank if you don’t know)',
  clinicPhoneLabel: 'Clinic or Hospital Phone Number (Optional)',
  clinicPhonePlaceholder: 'e.g. (555) 234-5678',
  callClinicHelpTitle: 'Call a Nearby Clinic or Hospital',
  callClinicHelpDesc: 'Not sure which doctor to visit or don’t know their name? Find nearby clinics below and tap the phone number to call them right away.',
  findClinicsNearMe: 'Find Clinics Near Me',
  searchClinicsByArea: 'Search Area',
  useThisClinic: 'Use for My Visit',
  whatHelpNeeded: 'What do you need help with? (Optional)',
  profileTitle: 'My Health Details',
  profileSubtitle: 'Keep your age, allergies, medicines, and family phone number up to date so everything fits you.',
  saveChanges: 'Save My Details',
  smartwatchTitle: 'Watch & Health Tracker',
  smartwatchSubtitle: 'Connect a Bluetooth heart monitor, upload watch files, or type in a number from your home meter.',
  reportsTitle: 'My Test Reports',
  reportsSubtitle: 'Keep all your blood tests, X-rays, and doctor notes organized in folders with simple explanations.',
  reportsUploadBtn: 'Add New Report',
  reportsCloseUpload: 'Close',
  reportsSearchPlaceholder: 'Search reports by name or lab...',
  nutritionTitle: 'Healthy Food Guide',
  nutritionSubtitle: 'Food suggestions based on your blood tests, food allergies, and doctor medicines.',
  nutritionGenerateBtn: 'Refresh My Food Guide',
  medicinesTitle: 'My Medicines & Alarms',
  medicinesSubtitle: 'Set friendly sound alarms for daily pills and keep track of whether you took them.',
  appointmentsTitle: 'Doctor Visits & Checkups',
  appointmentsSubtitle: 'Keep track of upcoming doctor visits and regular checkups so you never miss one.',
  billsTitle: 'Hospital Bills & Receipts',
  billsSubtitle: 'See what bills are paid, what is still due, and save simple copies of your receipts.',
  historyTitle: 'Past Health Records',
  historySubtitle: 'Look back at your older test reports, heart readings, and medicine logs side by side.',
  settingsTitle: 'Settings, Language & Sound',
  settingsSubtitle: 'Pick your preferred language, test the medicine alarm chime, or sign out safely.',
  signOutBtn: 'Sign Out',
  testChimeBtn: 'Test Alarm Sound',
};

const es: UiDictionary = {
  ...en,
  appTagline: 'Tu Ayudante Personal de Salud',
  welcome: 'Hola',
  patientIdLabel: 'Tu ID',
  searchPlaceholder: 'Escribe o usa el micrófono para buscar informes, medicinas...',
  noSearchMatches: 'No se encontraron resultados.',
  speakToSearch: 'Buscar por voz',
  speakQuestion: 'Hablar pregunta',
  stopListening: 'Parar micro',
  listeningNow: 'Escuchando... habla claro ahora',
  listenAloud: 'Escuchar',
  stopReading: 'Parar voz',
  notificationsTitle: 'Avisos y Recordatorios',
  unread: 'nuevos',
  markAllRead: 'Marcar todo visto',
  noNotifications: 'No hay avisos nuevos ahora.',
  emergencyButton: 'Ayuda Urgente',
  languageLabel: 'Idioma',
  navDashboard: 'Inicio',
  navProfile: 'Mis Datos de Salud',
  navSmartwatch: 'Reloj y Mediciones',
  navAgent: 'Preguntar al Ayudante',
  navReports: 'Mis Análisis y Informes',
  navNutrition: 'Guía de Comida Sana',
  navAppointments: 'Visitas al Médico',
  navMedicines: 'Mis Medicinas',
  navBills: 'Facturas y Recibos',
  navEmergency: 'Ayuda Urgente',
  navHistory: 'Historial Médico',
  navSettings: 'Ajustes y Sonido',
  authTitle: 'Tu Compañero Diario de Salud',
  authDesc: 'Guarda tus informes médicos, alarmas de medicinas, citas y datos de tu reloj en un lugar fácil de leer.',
  authSignInButton: 'Entrar con Google',
  authSigningIn: 'Entrando...',
  heartBeatTitle: 'Latidos del Corazón',
  oxygenLevelTitle: 'Nivel de Oxígeno',
  dailyStepsTitle: 'Pasos Hoy',
  sleepHoursTitle: 'Horas de Sueño',
  upcomingVisitsTitle: 'Próximas Citas',
  activeMedicinesTitle: 'Medicinas Actuales',
  myReportsTitle: 'Mis Informes',
  billsToPayTitle: 'Facturas Pendientes',
  recentAlertsTitle: 'Avisos Importantes',
  healthTipsTitle: 'Consejos de Salud',
  heartTrendTitle: 'Latidos en el Tiempo',
  oxygenTrendTitle: 'Oxígeno en el Tiempo',
  askHelperButton: 'Preguntar',
  openHelperButton: 'Hablar con el Ayudante',
  uploadReportButton: 'Subir Informe',
  foodGuideButton: 'Comida Sana',
  statusNormal: 'Todo se ve normal',
  statusOutside: 'Un poco fuera de lo habitual',
  statusCheckDoctor: 'Consulta con tu médico',
  statusNoReading: 'Sin lectura todavía',
  reminderHeader: 'Hora de tu Medicina',
  reminderMissedHeader: 'Medicina No Tomada',
  reminderStopSound: 'Parar Sonido',
  reminderTookIt: 'Sí, la Tomé',
  reminderDidNotTake: 'No la Tomé',
  reminderDismiss: 'Cerrar',
  agentTitle: 'Preguntar al Ayudante de Salud',
  agentInputPlaceholder: 'Escribe o toca el micrófono para preguntar...',
  agentSend: 'Enviar',
  emergencyTitle: 'Ayuda Urgente — Aviso Importante',
  callEmergency: 'Llamar a Emergencias',
  callContact: 'Llamar a Familiar',
  findNearbyHospitals: 'Buscar Hospitales Cercanos',
  tapToCall: 'Tocar para Llamar',
  callClinicHelpTitle: 'Llamar a una Clínica u Hospital Cercano',
  callClinicHelpDesc: '¿No sabes qué médico ver o su nombre? Busca clínicas cercanas y toca el teléfono para llamar.',
  findClinicsNearMe: 'Buscar Clínicas Cerca de Mí',
  useThisClinic: 'Usar para Mi Cita',
  profileTitle: 'Mis Datos de Salud',
  saveChanges: 'Guardar Cambios',
  smartwatchTitle: 'Reloj y Mediciones',
  reportsTitle: 'Mis Informes Médicos',
  reportsUploadBtn: 'Añadir Informe',
  nutritionTitle: 'Guía de Comida Sana',
  nutritionGenerateBtn: 'Actualizar Guía',
  medicinesTitle: 'Mis Medicinas y Alarmas',
  appointmentsTitle: 'Visitas al Médico',
  billsTitle: 'Facturas y Recibos',
  historyTitle: 'Historial de Salud',
  settingsTitle: 'Ajustes, Idioma y Sonido',
  signOutBtn: 'Cerrar Sesión',
  testChimeBtn: 'Probar Sonido',
};

const hi: UiDictionary = {
  ...en,
  appTagline: 'आपका सरल स्वास्थ्य साथी',
  welcome: 'नमस्ते',
  patientIdLabel: 'आपकी आईडी',
  searchPlaceholder: 'रिपोर्ट, दवाई या डॉक्टर खोजने के लिए लिखें या बोलें...',
  noSearchMatches: 'कोई जानकारी नहीं मिली।',
  speakToSearch: 'बोलकर खोजें',
  speakQuestion: 'बोलकर पूछें',
  stopListening: 'माइक बंद करें',
  listeningNow: 'सुन रहे हैं... अब साफ़ बोलें',
  listenAloud: 'सुनें',
  stopReading: 'आवाज़ रोकें',
  notificationsTitle: 'सूचनाएं और याद दिलाने वाले संदेश',
  unread: 'नए',
  markAllRead: 'सभी देखा हुआ चिह्नित करें',
  noNotifications: 'अभी कोई नया संदेश नहीं है।',
  emergencyButton: 'आपातकालीन मदद',
  languageLabel: 'भाषा',
  navDashboard: 'मुख्य पेज',
  navProfile: 'मेरी सेहत की जानकारी',
  navSmartwatch: 'घड़ी और जांच नंबर',
  navAgent: 'स्वास्थ्य सहायक से पूछें',
  navReports: 'मेरी जांच रिपोर्ट',
  navNutrition: 'अच्छे खाने की सलाह',
  navAppointments: 'डॉक्टर की तारीख',
  navMedicines: 'मेरी दवाइयां',
  navBills: 'बिल और रसीद',
  navEmergency: 'आपातकालीन मदद',
  navHistory: 'पुराना स्वास्थ्य रिकॉर्ड',
  navSettings: 'सेटिंग्स और आवाज़',
  authTitle: 'आपका आसान दैनिक स्वास्थ्य साथी',
  authDesc: 'अपनी जांच रिपोर्ट, दवाई के अलार्म, डॉक्टर की तारीख और घड़ी की जानकारी एक आसान जगह पर रखें।',
  authSignInButton: 'गूगल से शुरू करें',
  authSigningIn: 'लॉग इन हो रहा है...',
  heartBeatTitle: 'दिल की धड़कन',
  oxygenLevelTitle: 'ऑक्सीजन स्तर',
  dailyStepsTitle: 'आज के कदम',
  sleepHoursTitle: 'नींद के घंटे',
  upcomingVisitsTitle: 'आने वाली डॉक्टर तारीख',
  activeMedicinesTitle: 'अभी चल रही दवाइयां',
  myReportsTitle: 'मेरी रिपोर्ट',
  billsToPayTitle: 'बकाया बिल',
  recentAlertsTitle: 'ज़रूरी सूचनाएं',
  healthTipsTitle: 'आपके लिए सेहत सलाह',
  heartTrendTitle: 'दिल की धड़कन का ग्राफ',
  oxygenTrendTitle: 'ऑक्सीजन का ग्राफ',
  askHelperButton: 'सहायक से पूछें',
  openHelperButton: 'स्वास्थ्य सहायक से बात करें',
  uploadReportButton: 'रिपोर्ट जोड़ें',
  foodGuideButton: 'खाने की सलाह',
  statusNormal: 'सामान्य दिख रहा है',
  statusOutside: 'सामान्य से थोड़ा ऊपर या नीचे',
  statusCheckDoctor: 'कृपया डॉक्टर को दिखाएं',
  statusNoReading: 'अभी कोई रीडिंग नहीं है',
  reminderHeader: 'दवाई लेने का समय हो गया है',
  reminderMissedHeader: 'दवाई छूटने की सूचना',
  reminderStopSound: 'आवाज़ बंद करें',
  reminderTookIt: 'हाँ, मैंने खा ली',
  reminderDidNotTake: 'नहीं खाई',
  reminderDismiss: 'बंद करें',
  agentTitle: 'स्वास्थ्य सहायक से पूछें',
  agentInputPlaceholder: 'सवाल लिखें या माइक दबाकर बोलें...',
  agentSend: 'पूछें',
  agentThinking: 'आपकी रिपोर्ट देखकर सरल जवाब तैयार हो रहा है...',
  emergencyTitle: 'आपातकालीन मदद — ज़रूरी सावधानी',
  callEmergency: 'आपातकालीन नंबर पर कॉल करें',
  callContact: 'परिवार को कॉल करें',
  findNearbyHospitals: 'पास के अस्पताल खोजें',
  tapToCall: 'कॉल करने के लिए दबाएं',
  callClinicHelpTitle: 'पास के क्लिनिक या अस्पताल को कॉल करें',
  callClinicHelpDesc: 'पता नहीं किस डॉक्टर को दिखाना है या नाम नहीं पता? नीचे पास के क्लिनिक खोजें और कॉल करने के लिए नंबर दबाएं।',
  findClinicsNearMe: 'पास के क्लिनिक खोजें',
  useThisClinic: 'इस क्लिनिक को चुनें',
  profileTitle: 'मेरी सेहत की जानकारी',
  saveChanges: 'जानकारी सेव करें',
  smartwatchTitle: 'घड़ी और हेल्थ मीटर',
  reportsTitle: 'मेरी जांच रिपोर्ट',
  reportsUploadBtn: 'नई रिपोर्ट जोड़ें',
  nutritionTitle: 'अच्छे खाने की सलाह',
  nutritionGenerateBtn: 'नई सलाह बनाएं',
  medicinesTitle: 'मेरी दवाइयां और अलार्म',
  appointmentsTitle: 'डॉक्टर से मिलने की तारीख',
  billsTitle: 'अस्पताल बिल और रसीद',
  historyTitle: 'पुराना सेहत रिकॉर्ड',
  settingsTitle: 'सेटिंग्स, भाषा और आवाज़',
  signOutBtn: 'बाहर निकलें',
  testChimeBtn: 'अलार्म आवाज़ जांचें',
};

const ta: UiDictionary = {
  ...en,
  appTagline: 'உங்கள் எளிய உடல்நல உதவியாளர்',
  welcome: 'வணக்கம்',
  patientIdLabel: 'உங்கள் எண்',
  searchPlaceholder: 'மருந்து, அறிக்கை தேட தட்டச்சு செய்யவும் அல்லது பேசவும்...',
  speakToSearch: 'பேசி தேடு',
  speakQuestion: 'பேசி கேள்',
  stopListening: 'மைக்கை நிறுத்து',
  listeningNow: 'கேட்கிறது... தெளிவாகப் பேசுங்கள்',
  listenAloud: 'கேள்',
  stopReading: 'நிறுத்து',
  notificationsTitle: 'அறிவிப்புகள் மற்றும் நினைவூட்டல்கள்',
  emergencyButton: 'அவசர உதவி',
  languageLabel: 'மொழி',
  navDashboard: 'முகப்பு',
  navProfile: 'என் உடல்நல விவரம்',
  navSmartwatch: 'கடிகாரம் & அளவுகள்',
  navAgent: 'உதவியாளரிடம் கேள்',
  navReports: 'பரிசோதனை அறிக்கைகள்',
  navNutrition: 'நல்ல உணவு வழிகாட்டி',
  navAppointments: 'மருத்துவர் சந்திப்பு',
  navMedicines: 'என் மருந்துகள்',
  navBills: 'பில்கள் & ரசீது',
  navEmergency: 'அவசர உதவி',
  navHistory: 'பழைய பதிவுகள்',
  navSettings: 'அமைப்புகள் & ஒலி',
  authTitle: 'உங்கள் எளிய தினசரி ஆரோக்கிய துணை',
  authSignInButton: 'Google மூலம் தொடங்கு',
  heartBeatTitle: 'இதயத் துடிப்பு',
  oxygenLevelTitle: 'ஆக்ஸிஜன் அளவு',
  dailyStepsTitle: 'இன்றைய நடை',
  sleepHoursTitle: 'தூங்கிய நேரம்',
  upcomingVisitsTitle: 'அடுத்த மருத்துவர் சந்திப்பு',
  activeMedicinesTitle: 'தற்போதைய மருந்துகள்',
  myReportsTitle: 'என் அறிக்கைகள்',
  billsToPayTitle: 'செலுத்த வேண்டிய பில்',
  recentAlertsTitle: 'முக்கிய அறிவிப்புகள்',
  healthTipsTitle: 'உங்களுக்கான குறிப்புகள்',
  statusNormal: 'சாதாரணமாக உள்ளது',
  statusOutside: 'சற்று மாறுபட்டுள்ளது',
  statusCheckDoctor: 'மருத்துவரிடம் காண்பிக்கவும்',
  reminderHeader: 'மருந்து சாப்பிடும் நேரம்',
  reminderStopSound: 'ஒலியை நிறுத்து',
  reminderTookIt: 'ஆம், சாப்பிட்டேன்',
  reminderDidNotTake: 'இல்லை',
  reminderDismiss: 'மூடு',
  agentTitle: 'உதவியாளரிடம் கேளுங்கள்',
  agentInputPlaceholder: 'கேள்வி எழுதவும் அல்லது மைக்கை அழுத்திப் பேசவும்...',
  agentSend: 'கேள்',
  emergencyTitle: 'அவசர உதவி — முக்கிய எச்சரிக்கை',
  callEmergency: 'அவசர எண்ணை அழை',
  findNearbyHospitals: 'அருகிலுள்ள மருத்துவமனைகள்',
  signOutBtn: 'வெளியேறு',
  testChimeBtn: 'அலாரம் ஒலி சோதனை',
};

const te: UiDictionary = {
  ...en,
  appTagline: 'మీ సులభమైన ఆరోగ్య సహాయకుడు',
  welcome: 'నమస్కారం',
  patientIdLabel: 'మీ ఐడి',
  searchPlaceholder: 'రిపోర్టులు, మందులు వెతకడానికి టైప్ చేయండి లేదా మాట్లాడండి...',
  speakToSearch: 'మాట్లాడి వెతకండి',
  speakQuestion: 'మాట్లాడి అడగండి',
  stopListening: 'మైక్ ఆపండి',
  listeningNow: 'వింటున్నాము... స్పష్టంగా మాట్లాడండి',
  listenAloud: 'వినండి',
  stopReading: 'ఆపండి',
  notificationsTitle: 'సూచనలు మరియు రిమైండర్లు',
  emergencyButton: 'అత్యవసర సహాయం',
  languageLabel: 'భాష',
  navDashboard: 'హోమ్',
  navProfile: 'నా ఆరోగ్య వివరాలు',
  navSmartwatch: 'వాచ్ మరియు రీడింగ్స్',
  navAgent: 'సహాయకుడిని అడగండి',
  navReports: 'నా టెస్ట్ రిపోర్టులు',
  navNutrition: 'మంచి ఆహార సూచనలు',
  navAppointments: 'డాక్టర్ అపాయింట్‌మెంట్లు',
  navMedicines: 'నా మందులు',
  navBills: 'బిల్లులు & రసీదులు',
  navEmergency: 'అత్యవసర సహాయం',
  navHistory: 'పాత ఆరోగ్య వివరాలు',
  navSettings: 'సెట్టింగ్స్ & సౌండ్',
  authSignInButton: 'Google తో ప్రారంభించండి',
  heartBeatTitle: 'గుండె కొట్టుకోవడం',
  oxygenLevelTitle: 'ఆక్సిజన్ స్థాయి',
  dailyStepsTitle: 'రోజువారీ అడుగులు',
  sleepHoursTitle: 'నిద్ర సమయం',
  reminderHeader: 'మందు వేసుకునే సమయం',
  reminderStopSound: 'శబ్దం ఆపండి',
  reminderTookIt: 'అవును, వేసుకున్నాను',
  reminderDidNotTake: 'లేదు',
  agentTitle: 'ఆరోగ్య సహాయకుడిని అడగండి',
  agentInputPlaceholder: 'మీ ప్రశ్న రాయండి లేదా మైక్ నొక్కి మాట్లాడండి...',
  agentSend: 'అడగండి',
  callEmergency: 'అత్యవసర నంబర్ కు కాల్ చేయండి',
  signOutBtn: 'లాగ్ అవుట్',
};

const fr: UiDictionary = {
  ...en,
  appTagline: 'Votre Assistant Santé Personnel',
  welcome: 'Bonjour',
  patientIdLabel: 'Votre ID',
  searchPlaceholder: 'Écrivez ou parlez pour chercher rapports, médicaments...',
  speakToSearch: 'Chercher à la voix',
  speakQuestion: 'Poser à la voix',
  stopListening: 'Arrêter micro',
  listeningNow: 'Écoute... parlez clairement',
  listenAloud: 'Écouter',
  stopReading: 'Arrêter la voix',
  notificationsTitle: 'Alertes et Rappels',
  emergencyButton: 'Aide Urgente',
  languageLabel: 'Langue',
  navDashboard: 'Accueil',
  navProfile: 'Mes Infos Santé',
  navSmartwatch: 'Montre & Mesures',
  navAgent: 'Parler à l’Assistant',
  navReports: 'Mes Analyses',
  navNutrition: 'Guide Alimentaire',
  navAppointments: 'Rendez-vous Médecin',
  navMedicines: 'Mes Médicaments',
  navBills: 'Factures & Reçus',
  navEmergency: 'Aide Urgente',
  navHistory: 'Mon Historique',
  navSettings: 'Réglages & Son',
  authSignInButton: 'Se connecter avec Google',
  heartBeatTitle: 'Rythme Cardiaque',
  oxygenLevelTitle: 'Niveau d’Oxygène',
  dailyStepsTitle: 'Pas du Jour',
  sleepHoursTitle: 'Heures de Sommeil',
  reminderHeader: 'Heure de Votre Médicament',
  reminderStopSound: 'Couper le Son',
  reminderTookIt: 'Oui, Pris',
  reminderDidNotTake: 'Non Pris',
  agentTitle: 'Parler à l’Assistant Santé',
  agentInputPlaceholder: 'Écrivez ou utilisez le micro pour poser une question...',
  agentSend: 'Envoyer',
  callEmergency: 'Appeler les Urgences',
  signOutBtn: 'Se déconnecter',
};

const ar: UiDictionary = {
  ...en,
  appTagline: 'مساعدك الصحي الشخصي البسيط',
  welcome: 'مرحباً',
  patientIdLabel: 'رقمك الشخصي',
  searchPlaceholder: 'اكتب أو اضغط الميكروفون للبحث عن التقارير أو الأدوية...',
  speakToSearch: 'البحث بالصوت',
  speakQuestion: 'تحدث بسؤالك',
  stopListening: 'إيقاف الصوت',
  listeningNow: 'جاري الاستماع... تحدث بوضوح الآن',
  listenAloud: 'استمع',
  stopReading: 'إيقاف القراءة',
  notificationsTitle: 'التنبيهات والتذكير',
  emergencyButton: 'مساعدة طارئة',
  languageLabel: 'اللغة',
  navDashboard: 'الرئيسية',
  navProfile: 'بياناتي الصحية',
  navSmartwatch: 'الساعة والقياسات',
  navAgent: 'اسأل المساعد الصحي',
  navReports: 'تقارير الفحوصات',
  navNutrition: 'دليل الطعام الصحي',
  navAppointments: 'مواعيد الطبيب',
  navMedicines: 'أدويتي',
  navBills: 'الفواتير والإيصالات',
  navEmergency: 'مساعدة طارئة',
  navHistory: 'السجل الصحي السابق',
  navSettings: 'الإعدادات والصوت',
  authSignInButton: 'الدخول بحساب Google',
  heartBeatTitle: 'نبضات القلب',
  oxygenLevelTitle: 'نسبة الأكسجين',
  dailyStepsTitle: 'خطوات اليوم',
  sleepHoursTitle: 'ساعات النوم',
  reminderHeader: 'حان وقت دوائك',
  reminderStopSound: 'إيقاف الصوت',
  reminderTookIt: 'نعم، تناولته',
  reminderDidNotTake: 'لم أتناوله',
  agentTitle: 'اسأل المساعد الصحي',
  agentInputPlaceholder: 'اكتب سؤالك أو اضغط الميكروفون للتحدث...',
  agentSend: 'إرسال',
  callEmergency: 'اتصل بالطوارئ',
  signOutBtn: 'تسجيل الخروج',
};

const zh: UiDictionary = {
  ...en,
  appTagline: '您的贴心健康助手',
  welcome: '您好',
  patientIdLabel: '您的编号',
  searchPlaceholder: '输入或点击麦克风搜索报告、药品、预约...',
  speakToSearch: '语音搜索',
  speakQuestion: '语音提问',
  stopListening: '停止录音',
  listeningNow: '正在聆听... 请清晰说话',
  listenAloud: '朗读',
  stopReading: '停止朗读',
  notificationsTitle: '提醒与通知',
  emergencyButton: '紧急求助',
  languageLabel: '语言',
  navDashboard: '首页',
  navProfile: '我的健康资料',
  navSmartwatch: '手表与监测',
  navAgent: '问健康助手',
  navReports: '我的检查报告',
  navNutrition: '健康饮食指南',
  navAppointments: '看病预约',
  navMedicines: '我的药品',
  navBills: '账单与收据',
  navEmergency: '紧急求助',
  navHistory: '历史记录',
  navSettings: '设置与声音',
  authSignInButton: '使用 Google 登录',
  heartBeatTitle: '心跳次数',
  oxygenLevelTitle: '血氧水平',
  dailyStepsTitle: '今日步数',
  sleepHoursTitle: '睡眠时间',
  reminderHeader: '吃药时间到了',
  reminderStopSound: '关闭声音',
  reminderTookIt: '已吃药',
  reminderDidNotTake: '未吃药',
  agentTitle: '问健康助手',
  agentInputPlaceholder: '输入问题或点击麦克风说话...',
  agentSend: '发送',
  callEmergency: '拨打急救电话',
  signOutBtn: '退出登录',
};

export const TRANSLATIONS: Record<LanguageCode, UiDictionary> = {
  en,
  es,
  hi,
  ta,
  te,
  fr,
  ar,
  zh,
};

export function getLanguageMeta(code: LanguageCode): LanguageOption {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0];
}
