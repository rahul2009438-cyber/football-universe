-- Qualify auction_rooms.id in Read public or participating rooms RLS policy (Idempotent)
DROP POLICY IF EXISTS "Read public or participating rooms" ON public.auction_rooms;

CREATE POLICY "Read public or participating rooms" ON public.auction_rooms
  FOR SELECT
  USING (
    visibility = 'public'
    OR auth.uid() = host_user_id
    OR EXISTS (
      SELECT 1
      FROM public.room_participants rp
      WHERE rp.room_id = auction_rooms.id AND rp.user_id = auth.uid()
    )
  );
