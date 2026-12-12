CREATE TYPE "public"."email_status" AS ENUM('en_attente', 'envoye', 'echec');--> statement-breakpoint
CREATE TYPE "public"."groupe_structure" AS ENUM('cabinet_services_centraux', 'directions_generales', 'organismes_tutelle', 'directions_departementales');--> statement-breakpoint
CREATE TYPE "public"."role_code" AS ENUM('admin', 'charge_compte', 'superviseur_general');--> statement-breakpoint
CREATE TYPE "public"."token_kind" AS ENUM('invitation', 'reinitialisation');--> statement-breakpoint
CREATE TYPE "public"."categorie_materiel" AS ENUM('informatique', 'impression', 'mobilier', 'climatisation', 'roulant', 'cabinet');--> statement-breakpoint
CREATE TYPE "public"."nature_besoin" AS ENUM('nouvelle_dotation', 'remplacement', 'complement');--> statement-breakpoint
CREATE TYPE "public"."periode_campagne" AS ENUM('annee', 's1', 's2');--> statement-breakpoint
CREATE TYPE "public"."priorite_besoin" AS ENUM('urgente', 'elevee', 'normale');--> statement-breakpoint
CREATE TYPE "public"."statut_campagne" AS ENUM('planifiee', 'ouverte', 'cloturee');--> statement-breakpoint
CREATE TYPE "public"."statut_demande" AS ENUM('brouillon', 'envoyee', 'validee', 'renvoyee');--> statement-breakpoint
CREATE TYPE "public"."usage_besoin" AS ENUM('individuel', 'partage');--> statement-breakpoint
CREATE TYPE "public"."motif_report" AS ENUM('dependance_externe', 'surcharge', 'changement_priorite', 'attente_information', 'complexite_sous_estimee', 'erreur_saisie', 'autre');--> statement-breakpoint
CREATE TYPE "public"."origine_tache" AS ENUM('initiative', 'assignation', 'instruction');--> statement-breakpoint
CREATE TYPE "public"."priorite_tache" AS ENUM('critique', 'haute', 'normale', 'basse');--> statement-breakpoint
CREATE TYPE "public"."statut_espace" AS ENUM('planifie', 'en_cours', 'en_pause', 'cloture');--> statement-breakpoint
CREATE TYPE "public"."statut_report" AS ENUM('en_attente', 'approuve', 'refuse', 'remplace');--> statement-breakpoint
CREATE TYPE "public"."statut_tache" AS ENUM('a_faire', 'en_cours', 'bloquee', 'terminee', 'annulee');--> statement-breakpoint
CREATE TYPE "public"."type_espace" AS ENUM('projet', 'management', 'instruction');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_id" uuid,
	"module" text NOT NULL,
	"action" text NOT NULL,
	"entity_type" text,
	"entity_id" text,
	"summary" text DEFAULT '' NOT NULL,
	"details" jsonb,
	"ip" text
);
--> statement-breakpoint
CREATE TABLE "auth_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "token_kind" NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"to_email" text NOT NULL,
	"to_name" text,
	"subject" text NOT NULL,
	"body_text" text NOT NULL,
	"status" "email_status" DEFAULT 'en_attente' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"module" text NOT NULL,
	"title" text NOT NULL,
	"link" text,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "portal_modules" (
	"code" text PRIMARY KEY NOT NULL,
	"libelle" text NOT NULL,
	"actif" boolean DEFAULT true NOT NULL,
	"ordre" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip" text,
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid
);
--> statement-breakpoint
CREATE TABLE "structures" (
	"id" serial PRIMARY KEY NOT NULL,
	"sigle" text NOT NULL,
	"libelle" text NOT NULL,
	"groupe" "groupe_structure" NOT NULL,
	"effectif" integer DEFAULT 0 NOT NULL,
	"actif" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "supervision_observers" (
	"viewer_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"cascade" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supervision_observers_viewer_id_subject_id_pk" PRIMARY KEY("viewer_id","subject_id")
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"user_id" uuid NOT NULL,
	"role" "role_code" NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"granted_by" uuid,
	CONSTRAINT "user_roles_user_id_role_pk" PRIMARY KEY("user_id","role")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"nom" text NOT NULL,
	"prenoms" text NOT NULL,
	"fonction" text DEFAULT '' NOT NULL,
	"service" text DEFAULT '' NOT NULL,
	"telephone" text DEFAULT '' NOT NULL,
	"structure_id" integer NOT NULL,
	"supervisor_id" uuid,
	"password_hash" text,
	"actif" boolean DEFAULT true NOT NULL,
	"profil_complet" boolean DEFAULT false NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campagnes" (
	"id" serial PRIMARY KEY NOT NULL,
	"exercice" integer NOT NULL,
	"periode" "periode_campagne" NOT NULL,
	"ouverture" date NOT NULL,
	"cloture" date NOT NULL,
	"statut" "statut_campagne" DEFAULT 'planifiee' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campagnes_dates_ck" CHECK ("campagnes"."cloture" > "campagnes"."ouverture")
);
--> statement-breakpoint
CREATE TABLE "demande_lignes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"demande_id" uuid NOT NULL,
	"materiel_code" text,
	"libelle_libre" text,
	"quantite" integer NOT NULL,
	"nature" "nature_besoin" NOT NULL,
	"priorite" "priorite_besoin" NOT NULL,
	"usage" "usage_besoin" DEFAULT 'individuel' NOT NULL,
	"precisions" text DEFAULT '' NOT NULL,
	CONSTRAINT "demande_lignes_qte_ck" CHECK ("demande_lignes"."quantite" between 1 and 999),
	CONSTRAINT "demande_lignes_materiel_ck" CHECK (("demande_lignes"."materiel_code" is not null) <> ("demande_lignes"."libelle_libre" is not null))
);
--> statement-breakpoint
CREATE TABLE "demandes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text,
	"campagne_id" integer NOT NULL,
	"user_id" uuid NOT NULL,
	"statut" "statut_demande" DEFAULT 'brouillon' NOT NULL,
	"equipement_actuel" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"justification" text DEFAULT '' NOT NULL,
	"observations" text DEFAULT '' NOT NULL,
	"commentaire_superviseur" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"envoyee_at" timestamp with time zone,
	"validee_at" timestamp with time zone,
	"validee_par" uuid
);
--> statement-breakpoint
CREATE TABLE "materiels" (
	"code" text PRIMARY KEY NOT NULL,
	"libelle" text NOT NULL,
	"categorie" "categorie_materiel" NOT NULL,
	"actif" boolean DEFAULT true NOT NULL,
	"justification_obligatoire" boolean DEFAULT false NOT NULL,
	"ordre" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "espaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" "type_espace" NOT NULL,
	"nom" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"structure_id" integer NOT NULL,
	"chef_id" uuid,
	"debut" date,
	"fin" date,
	"statut" "statut_espace" DEFAULT 'en_cours' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tache_commentaires" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tache_id" uuid NOT NULL,
	"auteur_id" uuid NOT NULL,
	"texte" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tache_contributeurs" (
	"tache_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "tache_contributeurs_tache_id_user_id_pk" PRIMARY KEY("tache_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "tache_dependances" (
	"tache_id" uuid NOT NULL,
	"depend_de_id" uuid NOT NULL,
	CONSTRAINT "tache_dependances_tache_id_depend_de_id_pk" PRIMARY KEY("tache_id","depend_de_id"),
	CONSTRAINT "tache_dependances_self_ck" CHECK ("tache_dependances"."tache_id" <> "tache_dependances"."depend_de_id")
);
--> statement-breakpoint
CREATE TABLE "tache_fichiers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tache_id" uuid NOT NULL,
	"nom" text NOT NULL,
	"taille" integer NOT NULL,
	"mime" text NOT NULL,
	"chemin" text NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tache_historique" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tache_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_id" uuid,
	"texte" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tache_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tache_id" uuid NOT NULL,
	"demande_par" uuid NOT NULL,
	"decide_par" uuid,
	"statut" "statut_report" DEFAULT 'en_attente' NOT NULL,
	"ancienne_date" date NOT NULL,
	"nouvelle_date" date NOT NULL,
	"motif" "motif_report" NOT NULL,
	"commentaire" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "tache_sous_taches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tache_id" uuid NOT NULL,
	"libelle" text NOT NULL,
	"faite" boolean DEFAULT false NOT NULL,
	"ordre" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "taches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titre" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"espace_id" uuid NOT NULL,
	"responsable_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"origine" "origine_tache" NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"priorite" "priorite_tache" DEFAULT 'normale' NOT NULL,
	"statut" "statut_tache" DEFAULT 'a_faire' NOT NULL,
	"avancement" integer DEFAULT 0 NOT NULL,
	"privee" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"assignee_le" date NOT NULL,
	"echeance_initiale" date NOT NULL,
	"echeance" date NOT NULL,
	"demarree_le" date,
	"cloturee_at" timestamp with time zone,
	"recurrence" jsonb,
	"occurrence_precedente_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "taches_avancement_ck" CHECK ("taches"."avancement" between 0 and 100),
	CONSTRAINT "taches_echeances_ck" CHECK ("taches"."echeance_initiale" >= "taches"."assignee_le"),
	CONSTRAINT "taches_cloture_ck" CHECK (("taches"."statut" = 'terminee') = ("taches"."cloturee_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supervision_observers" ADD CONSTRAINT "supervision_observers_viewer_id_users_id_fk" FOREIGN KEY ("viewer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supervision_observers" ADD CONSTRAINT "supervision_observers_subject_id_users_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_structure_id_structures_id_fk" FOREIGN KEY ("structure_id") REFERENCES "public"."structures"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_supervisor_id_users_id_fk" FOREIGN KEY ("supervisor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demande_lignes" ADD CONSTRAINT "demande_lignes_demande_id_demandes_id_fk" FOREIGN KEY ("demande_id") REFERENCES "public"."demandes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demande_lignes" ADD CONSTRAINT "demande_lignes_materiel_code_materiels_code_fk" FOREIGN KEY ("materiel_code") REFERENCES "public"."materiels"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demandes" ADD CONSTRAINT "demandes_campagne_id_campagnes_id_fk" FOREIGN KEY ("campagne_id") REFERENCES "public"."campagnes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demandes" ADD CONSTRAINT "demandes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demandes" ADD CONSTRAINT "demandes_validee_par_users_id_fk" FOREIGN KEY ("validee_par") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "espaces" ADD CONSTRAINT "espaces_structure_id_structures_id_fk" FOREIGN KEY ("structure_id") REFERENCES "public"."structures"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "espaces" ADD CONSTRAINT "espaces_chef_id_users_id_fk" FOREIGN KEY ("chef_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "espaces" ADD CONSTRAINT "espaces_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_commentaires" ADD CONSTRAINT "tache_commentaires_tache_id_taches_id_fk" FOREIGN KEY ("tache_id") REFERENCES "public"."taches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_commentaires" ADD CONSTRAINT "tache_commentaires_auteur_id_users_id_fk" FOREIGN KEY ("auteur_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_contributeurs" ADD CONSTRAINT "tache_contributeurs_tache_id_taches_id_fk" FOREIGN KEY ("tache_id") REFERENCES "public"."taches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_contributeurs" ADD CONSTRAINT "tache_contributeurs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_dependances" ADD CONSTRAINT "tache_dependances_tache_id_taches_id_fk" FOREIGN KEY ("tache_id") REFERENCES "public"."taches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_dependances" ADD CONSTRAINT "tache_dependances_depend_de_id_taches_id_fk" FOREIGN KEY ("depend_de_id") REFERENCES "public"."taches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_fichiers" ADD CONSTRAINT "tache_fichiers_tache_id_taches_id_fk" FOREIGN KEY ("tache_id") REFERENCES "public"."taches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_fichiers" ADD CONSTRAINT "tache_fichiers_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_historique" ADD CONSTRAINT "tache_historique_tache_id_taches_id_fk" FOREIGN KEY ("tache_id") REFERENCES "public"."taches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_historique" ADD CONSTRAINT "tache_historique_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_reports" ADD CONSTRAINT "tache_reports_tache_id_taches_id_fk" FOREIGN KEY ("tache_id") REFERENCES "public"."taches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_reports" ADD CONSTRAINT "tache_reports_demande_par_users_id_fk" FOREIGN KEY ("demande_par") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_reports" ADD CONSTRAINT "tache_reports_decide_par_users_id_fk" FOREIGN KEY ("decide_par") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tache_sous_taches" ADD CONSTRAINT "tache_sous_taches_tache_id_taches_id_fk" FOREIGN KEY ("tache_id") REFERENCES "public"."taches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taches" ADD CONSTRAINT "taches_espace_id_espaces_id_fk" FOREIGN KEY ("espace_id") REFERENCES "public"."espaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taches" ADD CONSTRAINT "taches_responsable_id_users_id_fk" FOREIGN KEY ("responsable_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taches" ADD CONSTRAINT "taches_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_at_idx" ON "audit_logs" USING btree ("at");--> statement-breakpoint
CREATE INDEX "audit_actor_idx" ON "audit_logs" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "audit_entity_idx" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_tokens_hash_uq" ON "auth_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "email_outbox_status_idx" ON "email_outbox" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "notifications_user_idx" ON "notifications" USING btree ("user_id","read_at");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "structures_sigle_uq" ON "structures" USING btree ("sigle");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_uq" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "users_supervisor_idx" ON "users" USING btree ("supervisor_id");--> statement-breakpoint
CREATE INDEX "users_structure_idx" ON "users" USING btree ("structure_id");--> statement-breakpoint
CREATE UNIQUE INDEX "campagnes_ex_per_uq" ON "campagnes" USING btree ("exercice","periode");--> statement-breakpoint
CREATE INDEX "demande_lignes_demande_idx" ON "demande_lignes" USING btree ("demande_id");--> statement-breakpoint
CREATE UNIQUE INDEX "demandes_campagne_user_uq" ON "demandes" USING btree ("campagne_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "demandes_reference_uq" ON "demandes" USING btree ("reference");--> statement-breakpoint
CREATE INDEX "demandes_campagne_statut_idx" ON "demandes" USING btree ("campagne_id","statut");--> statement-breakpoint
CREATE INDEX "espaces_structure_idx" ON "espaces" USING btree ("structure_id","type");--> statement-breakpoint
CREATE INDEX "tache_commentaires_tache_idx" ON "tache_commentaires" USING btree ("tache_id");--> statement-breakpoint
CREATE INDEX "tache_historique_tache_idx" ON "tache_historique" USING btree ("tache_id","at");--> statement-breakpoint
CREATE INDEX "tache_reports_tache_idx" ON "tache_reports" USING btree ("tache_id","statut");--> statement-breakpoint
CREATE INDEX "tache_sous_taches_tache_idx" ON "tache_sous_taches" USING btree ("tache_id");--> statement-breakpoint
CREATE INDEX "taches_responsable_idx" ON "taches" USING btree ("responsable_id","statut");--> statement-breakpoint
CREATE INDEX "taches_espace_idx" ON "taches" USING btree ("espace_id");--> statement-breakpoint
CREATE INDEX "taches_echeance_idx" ON "taches" USING btree ("echeance");