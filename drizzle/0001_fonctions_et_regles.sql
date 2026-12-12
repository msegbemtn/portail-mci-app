-- Règles portées par la base de données elle-même : elles s'appliquent quel que soit le code qui écrit.

-- 1. Descendance hiérarchique d'une personne (tous niveaux), à partir du supérieur principal.
CREATE OR REPLACE FUNCTION descendants(root uuid)
RETURNS TABLE(user_id uuid, niveau int)
LANGUAGE sql STABLE AS $$
  WITH RECURSIVE arbre AS (
    SELECT u.id, 1 AS niveau FROM users u WHERE u.supervisor_id = root AND u.actif
    UNION
    SELECT u.id, a.niveau + 1 FROM users u JOIN arbre a ON u.supervisor_id = a.id
    WHERE u.actif AND a.niveau < 30
  )
  SELECT id, min(niveau) FROM arbre GROUP BY id;
$$;
--> statement-breakpoint

-- 2. Personnes dont un utilisateur peut voir les tâches :
--    lui-même, sa descendance, les personnes qu'il observe (avec leur équipe si « cascade »),
--    ou tout le monde pour un administrateur ou un superviseur général.
CREATE OR REPLACE FUNCTION visible_owner_ids(viewer uuid)
RETURNS TABLE(user_id uuid)
LANGUAGE sql STABLE AS $$
  SELECT u.id FROM users u
  WHERE EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = viewer AND r.role IN ('admin', 'superviseur_general'))
  UNION
  SELECT viewer
  UNION
  SELECT d.user_id FROM descendants(viewer) d
  UNION
  SELECT o.subject_id FROM supervision_observers o WHERE o.viewer_id = viewer
  UNION
  SELECT d.user_id FROM supervision_observers o, LATERAL descendants(o.subject_id) d
  WHERE o.viewer_id = viewer AND o.cascade;
$$;
--> statement-breakpoint

-- 3. Interdire les boucles dans l'organigramme (A supérieur de B supérieur de A).
CREATE OR REPLACE FUNCTION users_no_cycle() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.supervisor_id IS NULL THEN RETURN NEW; END IF;
  IF NEW.supervisor_id = NEW.id OR EXISTS (SELECT 1 FROM descendants(NEW.id) d WHERE d.user_id = NEW.supervisor_id) THEN
    RAISE EXCEPTION 'Boucle dans l''organigramme : ce supérieur fait partie de la descendance de la personne' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER users_no_cycle_trg BEFORE INSERT OR UPDATE OF supervisor_id ON users
FOR EACH ROW EXECUTE FUNCTION users_no_cycle();
--> statement-breakpoint

-- 4. Journal d'audit en ajout seul.
CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Le journal d''audit ne peut être ni modifié ni supprimé' USING ERRCODE = 'insufficient_privilege';
END $$;
--> statement-breakpoint
CREATE TRIGGER audit_logs_no_update BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
--> statement-breakpoint

-- 5. Historique des tâches et des reports : ajout seul également (une décision change le statut, rien d'autre).
CREATE OR REPLACE FUNCTION tache_historique_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM taches WHERE id = OLD.tache_id) THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'L''historique d''une tâche ne peut pas être modifié' USING ERRCODE = 'insufficient_privilege';
END $$;
--> statement-breakpoint
CREATE TRIGGER tache_historique_no_update BEFORE UPDATE ON tache_historique
FOR EACH ROW EXECUTE FUNCTION tache_historique_append_only();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION tache_reports_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.ancienne_date <> OLD.ancienne_date OR NEW.nouvelle_date <> OLD.nouvelle_date OR NEW.motif <> OLD.motif
     OR NEW.demande_par <> OLD.demande_par OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Un report enregistré ne peut pas être modifié, seulement décidé' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF OLD.statut <> 'en_attente' THEN
    RAISE EXCEPTION 'Ce report a déjà été décidé' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER tache_reports_guard_trg BEFORE UPDATE ON tache_reports
FOR EACH ROW EXECUTE FUNCTION tache_reports_guard();
--> statement-breakpoint

-- 6. Une seule demande de report en attente par tâche.
CREATE UNIQUE INDEX tache_reports_un_seul_en_attente ON tache_reports (tache_id) WHERE statut = 'en_attente';
--> statement-breakpoint

-- 7. Mise à jour automatique de updated_at.
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
--> statement-breakpoint
CREATE TRIGGER users_touch BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER demandes_touch BEFORE UPDATE ON demandes FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER taches_touch BEFORE UPDATE ON taches FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
