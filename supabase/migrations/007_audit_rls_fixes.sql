-- Football Universe Audit RLS & Progression Integrity Fixes (Idempotent)

-- 1. Hide visibility='private' auction rooms from direct anon/non-member RLS queries
DROP POLICY IF EXISTS "Public read rooms" ON public.auction_rooms;
DROP POLICY IF EXISTS "Read public or participating rooms" ON public.auction_rooms;

CREATE POLICY "Read public or participating rooms" ON public.auction_rooms
  FOR SELECT
  USING (
    visibility = 'public'
    OR auth.uid() = host_user_id
    OR EXISTS (
      SELECT 1
      FROM public.room_participants rp
      WHERE rp.room_id = id AND rp.user_id = auth.uid()
    )
  );

-- 2. Restrict direct squads SELECT to owner or public/host auction rooms
DROP POLICY IF EXISTS "Public read squads" ON public.squads;
DROP POLICY IF EXISTS "Read own or public room squads" ON public.squads;

CREATE POLICY "Read own or public room squads" ON public.squads
  FOR SELECT
  USING (
    auth.uid() = user_id
    OR (
      room_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.auction_rooms ar
        WHERE ar.id = room_id AND (ar.visibility = 'public' OR ar.host_user_id = auth.uid())
      )
    )
  );

-- 3. Prevent direct client-role tampering of profile progression / reputation / achievements
CREATE OR REPLACE FUNCTION public.protect_profile_progression()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.reputation_points := 0;
      NEW.manager_level := 1;
      NEW.achievements := '{}'::text[];
      NEW.stats := '{"auctions_played":0,"players_signed":0,"total_spent":0}'::jsonb;
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.reputation_points := OLD.reputation_points;
      NEW.manager_level := OLD.manager_level;
      NEW.achievements := OLD.achievements;
      NEW.stats := OLD.stats;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_progression ON public.profiles;
CREATE TRIGGER trg_protect_profile_progression
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_progression();
