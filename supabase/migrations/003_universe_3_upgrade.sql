-- Football Universe 3.0 Upgrade Migration (Non-destructive, Idempotent)
ALTER TABLE public.auction_rooms
  ADD COLUMN IF NOT EXISTS unsold_queue text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS last_settled_lot jsonb,
  ADD COLUMN IF NOT EXISTS fairness_flags jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.club_identities
  ADD COLUMN IF NOT EXISTS home_kit_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS away_kit_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS third_kit_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS kit_presets jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT true;

ALTER TABLE public.squads
  ADD COLUMN IF NOT EXISTS tactical_presets jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_room_participants_budget_non_negative'
  ) THEN
    UPDATE public.room_participants SET budget_remaining = 0 WHERE budget_remaining < 0;
    ALTER TABLE public.room_participants
      ADD CONSTRAINT chk_room_participants_budget_non_negative CHECK (budget_remaining >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_bids_room_created ON public.bids(room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_purchases_participant ON public.purchases(participant_id);
CREATE INDEX IF NOT EXISTS idx_purchases_player ON public.purchases(player_id);
CREATE INDEX IF NOT EXISTS idx_squads_user ON public.squads(user_id);

CREATE OR REPLACE FUNCTION public.settle_current_lot(p_room_id uuid, p_force boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_room public.auction_rooms%ROWTYPE;
  v_winner public.room_participants%ROWTYPE;
  v_player public.players%ROWTYPE;
  v_next_player public.players%ROWTYPE;
  v_next_idx int;
  v_next_player_id text;
  v_countdown int;
  v_outcome text;
  v_q_len int;
  v_new_status text;
  v_base_floor int;
  v_budget_scale numeric;
  v_next_start int;
  v_settled_snap jsonb := NULL;
  v_unsold_arr text[];
BEGIN
  SELECT * INTO v_room FROM public.auction_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Room not found');
  END IF;
  IF v_room.status IS DISTINCT FROM 'live' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Room is not live');
  END IF;
  IF NOT p_force AND v_room.round_ends_at IS NOT NULL AND now() < v_room.round_ends_at THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Countdown still active');
  END IF;

  v_unsold_arr := COALESCE(v_room.unsold_queue, '{}'::text[]);

  IF v_room.current_player_id IS NOT NULL THEN
    SELECT * INTO v_player FROM public.players WHERE id = v_room.current_player_id;
    IF v_room.highest_bidder_slot_id IS NOT NULL AND v_room.current_bid > 0 THEN
      SELECT * INTO v_winner FROM public.room_participants WHERE id = v_room.highest_bidder_slot_id FOR UPDATE;
      IF FOUND AND v_winner.budget_remaining >= v_room.current_bid THEN
        INSERT INTO public.purchases (room_id, player_id, participant_id, price, lot_number)
        VALUES (p_room_id, v_room.current_player_id, v_winner.id, v_room.current_bid, v_room.current_queue_index + 1)
        ON CONFLICT (room_id, player_id) DO NOTHING;

        IF FOUND THEN
          UPDATE public.room_participants SET budget_remaining = budget_remaining - v_room.current_bid WHERE id = v_winner.id;
        END IF;

        v_unsold_arr := array_remove(v_unsold_arr, v_room.current_player_id);
        v_outcome := 'sold';
        v_settled_snap := jsonb_build_object(
          'player_id', v_room.current_player_id,
          'player_name', COALESCE(v_player.common_name, v_room.current_player_id),
          'position', COALESCE(v_player.position, 'MID'),
          'outcome', 'sold',
          'winner_slot_id', v_winner.id,
          'winner_club_id', v_winner.club_id,
          'winner_club_name', v_winner.club_name,
          'winner_manager_name', v_winner.manager_name,
          'price', v_room.current_bid,
          'lot_number', v_room.current_queue_index + 1,
          'settled_at', now()
        );

        INSERT INTO public.room_messages (room_id, participant_id, sender_name, message_type, content)
        VALUES (
          p_room_id,
          v_winner.id,
          'Auctioneer',
          'sold',
          COALESCE(v_player.common_name, v_room.current_player_id) || ' SOLD to ' || v_winner.club_name || ' (' || v_winner.manager_name || ') for €' || v_room.current_bid || 'M'
        );
      ELSE
        v_outcome := 'unsold';
        IF NOT (v_room.current_player_id = ANY(v_unsold_arr)) THEN
          v_unsold_arr := array_append(v_unsold_arr, v_room.current_player_id);
        END IF;
        v_settled_snap := jsonb_build_object(
          'player_id', v_room.current_player_id,
          'player_name', COALESCE(v_player.common_name, v_room.current_player_id),
          'position', COALESCE(v_player.position, 'MID'),
          'outcome', 'unsold',
          'winner_slot_id', NULL,
          'winner_club_id', NULL,
          'winner_club_name', NULL,
          'winner_manager_name', NULL,
          'price', 0,
          'lot_number', v_room.current_queue_index + 1,
          'settled_at', now()
        );
      END IF;
    ELSE
      v_outcome := 'unsold';
      IF NOT (v_room.current_player_id = ANY(v_unsold_arr)) THEN
        v_unsold_arr := array_append(v_unsold_arr, v_room.current_player_id);
      END IF;
      v_settled_snap := jsonb_build_object(
        'player_id', v_room.current_player_id,
        'player_name', COALESCE(v_player.common_name, v_room.current_player_id),
        'position', COALESCE(v_player.position, 'MID'),
        'outcome', 'unsold',
        'winner_slot_id', NULL,
        'winner_club_id', NULL,
        'winner_club_name', NULL,
        'winner_manager_name', NULL,
        'price', 0,
        'lot_number', v_room.current_queue_index + 1,
        'settled_at', now()
      );
      INSERT INTO public.room_messages (room_id, participant_id, sender_name, message_type, content)
      VALUES (p_room_id, NULL, 'Auctioneer', 'unsold', COALESCE(v_player.common_name, v_room.current_player_id) || ' went UNSOLD');
    END IF;
  ELSE
    v_outcome := 'skipped';
  END IF;

  v_next_idx := v_room.current_queue_index + 1;
  v_q_len := COALESCE(array_length(v_room.player_queue, 1), 0);
  v_countdown := COALESCE((v_room.config->>'countdown_seconds')::int, 22);

  IF v_next_idx < v_q_len THEN
    v_next_player_id := v_room.player_queue[v_next_idx + 1];
    SELECT * INTO v_next_player FROM public.players WHERE id = v_next_player_id;
    v_base_floor := GREATEST(1, COALESCE((v_room.config->>'starting_bid')::int, 8));
    v_budget_scale := GREATEST(0.35, LEAST(3.0, COALESCE((v_room.config->>'starting_budget')::numeric, 750) / 750.0));
    v_next_start := GREATEST(
      v_base_floor,
      LEAST(
        ROUND(COALESCE(v_next_player.base_auction_value, 20) * 0.35 * v_budget_scale)::int,
        ROUND(COALESCE((v_room.config->>'starting_budget')::numeric, 750) * 0.12)::int
      )
    );
    v_new_status := 'live';

    UPDATE public.auction_rooms
    SET
      current_queue_index = v_next_idx,
      current_player_id = v_next_player_id,
      current_bid = 0,
      highest_bidder_slot_id = NULL,
      lot_starting_bid = v_next_start,
      round_started_at = now(),
      round_ends_at = now() + (v_countdown || ' seconds')::interval,
      status = 'live',
      unsold_queue = v_unsold_arr,
      last_settled_lot = v_settled_snap,
      version = version + 1
    WHERE id = p_room_id;
  ELSE
    v_next_player_id := NULL;
    v_new_status := 'completed';

    UPDATE public.auction_rooms
    SET
      current_queue_index = v_next_idx,
      current_player_id = NULL,
      current_bid = 0,
      highest_bidder_slot_id = NULL,
      round_ends_at = NULL,
      status = 'completed',
      unsold_queue = v_unsold_arr,
      last_settled_lot = v_settled_snap,
      version = version + 1
    WHERE id = p_room_id;

    INSERT INTO public.room_messages (room_id, participant_id, sender_name, message_type, content)
    VALUES (p_room_id, NULL, 'Auctioneer', 'system', 'Auction completed! Final club vaults and tactical standings are ready.');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'outcome', v_outcome,
    'settled_lot', v_settled_snap,
    'next_player_id', v_next_player_id,
    'status', v_new_status,
    'version', v_room.version + 1
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.settle_current_lot(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_current_lot(uuid, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.start_reauction_round(p_room_id uuid, p_player_ids text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_room public.auction_rooms%ROWTYPE;
  v_eligible text[];
  v_first_id text;
  v_first_player public.players%ROWTYPE;
  v_countdown int;
  v_base_floor int;
  v_budget_scale numeric;
  v_first_start int;
BEGIN
  SELECT * INTO v_room FROM public.auction_rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Room not found');
  END IF;
  IF v_room.status IS DISTINCT FROM 'completed' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Re-auction rounds launch after the main round finishes');
  END IF;

  SELECT array_agg(pid) INTO v_eligible
  FROM (
    SELECT unnest(p_player_ids) AS pid
  ) q
  WHERE pid = ANY(COALESCE(v_room.unsold_queue, '{}'::text[]))
    AND NOT EXISTS (
      SELECT 1 FROM public.purchases pur WHERE pur.room_id = p_room_id AND pur.player_id = q.pid
    );

  IF v_eligible IS NULL OR array_length(v_eligible, 1) IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'No eligible unsold players selected for re-auction');
  END IF;

  v_first_id := v_eligible[1];
  SELECT * INTO v_first_player FROM public.players WHERE id = v_first_id;
  v_countdown := COALESCE((v_room.config->>'countdown_seconds')::int, 20);
  v_base_floor := GREATEST(1, FLOOR(COALESCE((v_room.config->>'starting_bid')::int, 8) * 0.75)::int);
  v_budget_scale := GREATEST(0.35, LEAST(3.0, COALESCE((v_room.config->>'starting_budget')::numeric, 750) / 750.0));
  v_first_start := GREATEST(
    v_base_floor,
    LEAST(
      ROUND(COALESCE(v_first_player.base_auction_value, 16) * 0.28 * v_budget_scale)::int,
      ROUND(COALESCE((v_room.config->>'starting_budget')::numeric, 750) * 0.10)::int
    )
  );

  UPDATE public.auction_rooms
  SET
    status = 'live',
    player_queue = v_eligible,
    current_queue_index = 0,
    current_player_id = v_first_id,
    current_bid = 0,
    highest_bidder_slot_id = NULL,
    lot_starting_bid = v_first_start,
    round_started_at = now(),
    round_ends_at = now() + (v_countdown || ' seconds')::interval,
    last_settled_lot = NULL,
    version = version + 1
  WHERE id = p_room_id;

  INSERT INTO public.room_messages (room_id, participant_id, sender_name, message_type, content)
  VALUES (p_room_id, NULL, 'Auctioneer', 'system', 'Re-Auction Round started with ' || array_length(v_eligible, 1) || ' unsold player(s)!');

  RETURN jsonb_build_object('ok', true, 'count', array_length(v_eligible, 1), 'first_player_id', v_first_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.start_reauction_round(uuid, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_reauction_round(uuid, text[]) TO service_role;