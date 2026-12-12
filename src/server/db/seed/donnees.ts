/** Référentiels initiaux : repris du fichier consolidé actuel des besoins des structures. */
export const STRUCTURES: [sigle: string, libelle: string, groupe: "cabinet_services_centraux" | "directions_generales" | "organismes_tutelle" | "directions_departementales", effectif: number][] = [
  ["CABINET", "Cabinet du Ministre", "cabinet_services_centraux", 24],
  ["SGM", "Secrétariat général du ministère", "cabinet_services_centraux", 12],
  ["CCMP", "Cellule de contrôle des marchés publics", "cabinet_services_centraux", 8],
  ["DRFM", "Direction des ressources financières et du matériel", "cabinet_services_centraux", 28],
  ["DPP", "Direction de la programmation et de la prospective", "cabinet_services_centraux", 20],
  ["DRH", "Direction des ressources humaines", "cabinet_services_centraux", 16],
  ["DIP", "DIP", "cabinet_services_centraux", 10],
  ["IGM", "Inspection générale du ministère", "cabinet_services_centraux", 9],
  ["DGCI", "DGCI", "directions_generales", 38],
  ["DGCE", "DGCE", "directions_generales", 32],
  ["DGDI", "DGDI", "directions_generales", 26],
  ["CEPAG", "CEPAG", "organismes_tutelle", 14],
  ["ANAPI", "ANAPI", "organismes_tutelle", 18],
  ["ABENOR", "ABENOR", "organismes_tutelle", 12],
  ["ABMCQ", "ABMCQ", "organismes_tutelle", 11],
  ["DDIC AD", "DDIC Atacora-Donga", "directions_departementales", 9],
  ["DDIC AL", "DDIC Atlantique-Littoral", "directions_departementales", 12],
  ["DDIC BA", "DDIC Borgou-Alibori", "directions_departementales", 10],
  ["DDIC MC", "DDIC Mono-Couffo", "directions_departementales", 8],
  ["DDIC OP", "DDIC Ouémé-Plateau", "directions_departementales", 11],
  ["DDIC ZC", "DDIC Zou-Collines", "directions_departementales", 9],
];

type Cat = "informatique" | "impression" | "mobilier" | "climatisation" | "roulant" | "cabinet";
/** Le code Mxx reprend le N° d'ordre du fichier consolidé ; M33 à M35 sont des ajouts proposés. */
export const MATERIELS: [code: string, libelle: string, categorie: Cat][] = [
  ["M23", "Ordinateur de bureau", "informatique"], ["M22", "Ordinateur portable", "informatique"], ["M21", "Disque dur externe", "informatique"], ["M12", "Onduleur 1500 VA", "informatique"], ["M35", "Routeur / modem Internet", "informatique"], ["M34", "Vidéoprojecteur", "informatique"], ["M27", "Serveur (type HP ProLiant)", "informatique"],
  ["M24", "Imprimante noir et blanc", "impression"], ["M13", "Imprimante couleur", "impression"], ["M01", "Copieur multifonction", "impression"], ["M15", "Copieur grande capacité", "impression"], ["M33", "Scanner de documents", "impression"], ["M28", "Imprimante à cartes double face", "impression"], ["M02", "Appareil de reliure", "impression"], ["M25", "Broyeur de papier", "impression"], ["M19", "Télécopieur (fax)", "impression"], ["M17", "Machine à écrire (cartes)", "impression"],
  ["M11", "Bureau cadre", "mobilier"], ["M10", "Bureau directeur", "mobilier"], ["M31", "Bureau secrétaire avec chaise", "mobilier"], ["M20", "Fauteuil cadre", "mobilier"], ["M32", "Fauteuil directeur ergonomique", "mobilier"], ["M30", "Chaise visiteur", "mobilier"], ["M08", "Armoire de rangement", "mobilier"], ["M09", "Coffre-fort", "mobilier"], ["M14", "Canapé trois places", "mobilier"], ["M06", "Salon complet avec guéridon (directeur)", "mobilier"], ["M16", "Chaises rembourrées pour salle de conférence", "mobilier"],
  ["M07", "Climatiseur", "climatisation"],
  ["M18", "Moto à deux roues", "roulant"], ["M29", "Véhicule léger", "roulant"], ["M26", "Véhicule pick-up", "roulant"],
  ["M03", "Bureau Ministre", "cabinet"], ["M04", "Salon complet avec guéridon (Ministre)", "cabinet"], ["M05", "Fauteuil visiteur Ministre", "cabinet"],
];

export const NOMS = ["ADJOVI", "HOUNSOU", "ALLADAYE", "KPOSSOU", "ZINSOU", "TOSSOU", "AHOUANSOU", "HOUNKPATIN", "DOSSOU", "AGBO", "KPADONOU", "GBAGUIDI", "TCHIBOZO", "ADJAHO", "SOSSOU", "HOUNGBO", "AKPOVI", "ASSOGBA", "DEGBEY", "SANNI", "OROU", "YAROU", "IDRISSOU", "CHABI", "ALAO", "FAGLA", "GANDONOU", "KOUTON", "LOKO", "MEDEGAN", "DANSOU", "HOUESSOU", "KIKI", "SEKO", "AGOSSOU"];
export const PRENOMS = ["Mireille", "Arnaud", "Brigitte", "Nadège", "Sylvain", "Carine", "Hermann", "Josiane", "Kevin", "Murielle", "Ulrich", "Bérénice", "Rodrigue", "Félicité", "Armel", "Gisèle", "Serge", "Aïcha", "Ibrahim", "Moussa", "Fatoumata", "Abdou", "Victorin", "Edwige", "Landry", "Clarisse", "Parfait", "Honorine", "Wilfried", "Sandrine", "Thierry", "Cyrille"];

export const PROJETS: [nom: string, sigle: string, taches: string[]][] = [
  ["Plateforme nationale de relevé des prix", "DGCI", ["Rédiger les termes de référence", "Cartographier les marchés pilotes", "Recruter les enquêteurs", "Paramétrer le formulaire mobile", "Former les points focaux départementaux", "Tester la remontée des prix"]],
  ["Ligne Verte 113", "DGCI", ["Définir le circuit de traitement des plaintes", "Désigner les points focaux par agence", "Rédiger le script d'accueil", "Préparer l'audit de sécurité"]],
  ["Portail interne du ministère", "DIP", ["Recueillir les commentaires des directions", "Rédiger la demande de serveurs", "Paramétrer les comptes utilisateurs", "Former les administrateurs", "Préparer la mise en production"]],
  ["Budget 2027", "DRFM", ["Consolider les besoins des directions", "Arbitrer les dépenses de fonctionnement", "Préparer les conférences budgétaires", "Rédiger la note de présentation"]],
  ["Campagne de contrôle des prix de fin d'année", "DGCI", ["Planifier les descentes sur les marchés", "Mobiliser les brigades départementales", "Publier le communiqué", "Compiler les procès-verbaux"]],
  ["Plan de formation 2027", "DRH", ["Recenser les besoins de formation", "Consulter les organismes de formation", "Valider le plan avec le SGM"]],
  ["Stratégie de promotion des exportations", "DGCE", ["Analyser les flux d'exportation 2025", "Consulter les faîtières", "Rédiger l'avant-projet de stratégie", "Organiser l'atelier de validation"]],
  ["Tableau de bord des indicateurs du ministère", "DPP", ["Définir les indicateurs", "Collecter les données de référence", "Concevoir le tableau de bord"]],
];

export const TACHES_COURANTES = ["Préparer la réunion de direction hebdomadaire", "Rédiger le compte rendu de la réunion", "Répondre au courrier du SGM", "Mettre à jour le tableau de suivi des dossiers", "Préparer la note de synthèse mensuelle", "Instruire le dossier de demande d'agrément", "Analyser le rapport trimestriel", "Préparer la mission de terrain", "Relancer les structures pour les données", "Vérifier les pièces justificatives", "Rédiger le projet de lettre au ministère partenaire", "Mettre à jour la base des opérateurs", "Préparer la présentation pour le conseil de cabinet", "Suivre l'exécution des recommandations de l'audit"];

export const INSTRUCTIONS: [titre: string, sigle: string, creeIlYa: number, echeanceDans: number, terminee: boolean][] = [
  ["Note technique sur l'évolution des prix du ciment", "DGCI", 20, -4, false],
  ["Point d'avancement de la Ligne Verte 113", "DGCI", 15, 3, true],
  ["Bilan des contrôles de prix de fin d'année", "DGCI", 8, 10, false],
  ["Proposition de mesures d'allègement pour les petits commerçants", "DPP", 25, -6, false],
  ["Situation de l'exécution du budget 2026", "DRFM", 18, -1, true],
  ["Projet de réponse au courrier de l'OMC", "DGCE", 14, -3, false],
  ["Présentation du portail interne en conseil de cabinet", "DIP", 6, 6, false],
];
