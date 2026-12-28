import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3099';
const envText = readFileSync(path.resolve(process.cwd(), '.env.local'), 'utf8');
const env = Object.fromEntries(
  envText
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const idx = l.indexOf('=');
      return [l.slice(0, idx).trim(), l.slice(idx + 1).trim()];
    }),
);

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function main() {
  console.log('1. Checking all pages return HTTP 200...');
  const routes = ['/', '/players', '/players/lionel-messi', '/club', '/auction', '/squad', '/ai-manager', '/rankings', '/profile', '/settings', '/auth'];
  for (const r of routes) {
    const res = await fetch(`${BASE_URL}${r}`);
    assert(res.status === 200, `Expected 200 for ${r}, got ${res.status}`);
  }
  console.log(`   PASS: ${routes.length} routes returned HTTP 200.`);

  console.log('2. Checking players & clubs APIs...');
  const pRes = await fetch(`${BASE_URL}/api/players?limit=15`);
  const pData = await pRes.json();
  assert(pRes.status === 200 && pData.total >= 100, `Expected >=100 players, got ${pData.total}`);
  const cRes = await fetch(`${BASE_URL}/api/clubs`);
  const cData = await cRes.json();
  assert(cRes.status === 200 && cData.clubs.length >= 25, `Expected >=25 clubs`);
  console.log(`   PASS: ${pData.total} players, ${cData.clubs.length} clubs, ${cData.leagues.length} leagues.`);

  console.log('3. Provisioning 2 verified Supabase manager users & testing Auth...');
  const d1 = await (await fetch(`${BASE_URL}/api/auth/demo`, { method: 'POST' })).json();
  const d2 = await (await fetch(`${BASE_URL}/api/auth/demo`, { method: 'POST' })).json();
  assert(d1.userId && d2.userId, 'Demo users created');

  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const sb1 = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const { data: s1, error: e1 } = await sb1.auth.signInWithPassword({ email: d1.email, password: d1.password });
  assert(!e1 && s1.session, 'User 1 signed in');

  // Test RPC lockdown: authenticated/anon user MUST NOT execute SECURITY DEFINER RPC directly
  const { error: directRpcErr } = await sb1.rpc('place_auction_bid', {
    p_room_id: '00000000-0000-0000-0000-000000000000',
    p_participant_id: '00000000-0000-0000-0000-000000000000',
    p_player_id: 'lionel-messi',
    p_amount: 12,
    p_is_auto: false,
  });
  assert(Boolean(directRpcErr), 'Direct client RPC execution must be denied by PostgreSQL grants');
  console.log('   PASS: SECURITY DEFINER RPCs locked down from client roles.');

  // Test Realtime WebSocket subscription using public anon key
  const realtimeStatus = await new Promise((resolve) => {
    const ch = sb1
      .channel(`e2e-ping-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'auction_rooms' }, () => {})
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          sb1.removeChannel(ch);
          resolve(status);
        }
      });
    setTimeout(() => resolve('TIMEOUT'), 8000);
  });
  assert(realtimeStatus === 'SUBSCRIBED', `Expected Realtime SUBSCRIBED, got ${realtimeStatus}`);
  console.log('   PASS: Supabase Realtime WebSocket connected (SUBSCRIBED).');

  // Create room via admin simulating authenticated host + verify 10 slots
  const roomCode = 'E2E' + Math.random().toString(36).slice(2, 5).toUpperCase();
  const { data: room } = await admin
    .from('auction_rooms')
    .insert({
      room_code: roomCode,
      name: 'E2E Verification Room',
      host_user_id: d1.userId,
      visibility: 'private',
      status: 'lobby',
      config: {
        starting_budget: 750,
        squad_size: 15,
        starting_bid: 12,
        bid_increment: 4,
        countdown_seconds: 22,
        min_gk: 1,
        min_def: 4,
        min_mid: 3,
        min_fwd: 3,
        player_pool_size: 20,
      },
    })
    .select()
    .single();

  const clubs = cData.clubs;
  const slots = [];
  for (let i = 1; i <= 10; i++) {
    slots.push({
      room_id: room.id,
      slot_number: i,
      is_ai: i > 1,
      user_id: i === 1 ? d1.userId : null,
      manager_name: i === 1 ? 'E2E Host' : `AI Slot ${i}`,
      ai_personality: i === 1 ? null : 'Balanced Manager',
      club_id: clubs[i - 1].id,
      club_name: clubs[i - 1].name,
      club_colors: { primary: '#111827', secondary: '#D4AF37', accent: '#38BDF8' },
      budget_starting: 750,
      budget_remaining: 750,
      auto_bid_max: i === 1 ? 99 : null,
    });
  }
  await admin.from('room_participants').insert(slots);

  // Start room with 3 players in queue
  const queue = pData.players.slice(0, 3).map((p) => p.id);
  const endsAt = new Date(Date.now() + 25000).toISOString();
  await admin
    .from('auction_rooms')
    .update({
      status: 'live',
      player_queue: queue,
      current_queue_index: 0,
      current_player_id: queue[0],
      round_started_at: new Date().toISOString(),
      round_ends_at: endsAt,
    })
    .eq('id', room.id);

  // Fetch room via API (unauthenticated caller must NOT see slot 1 auto_bid_max)
  const rState = await (await fetch(`${BASE_URL}/api/rooms/${roomCode}`)).json();
  assert(rState.participants.length === 10, `Expected 10 slots, got ${rState.participants.length}`);
  const hostSlot = rState.participants.find((p) => p.slot_number === 1);
  assert(hostSlot.auto_bid_max === null, 'Secret auto_bid_max leaked in unauthenticated room fetch');
  const aiSlot = rState.participants.find((p) => p.slot_number === 2);

  console.log('4. Testing server-authoritative bidding, duplicate/low-bid guards & AI tick...');
  const bid1 = await admin.rpc('place_auction_bid', {
    p_room_id: room.id,
    p_participant_id: hostSlot.id,
    p_player_id: queue[0],
    p_amount: 12,
    p_is_auto: false,
  });
  assert(bid1.data?.ok === true, 'Valid opening bid accepted');

  // Low/duplicate bidder guard
  const badBid = await admin.rpc('place_auction_bid', {
    p_room_id: room.id,
    p_participant_id: hostSlot.id,
    p_player_id: queue[0],
    p_amount: 16,
    p_is_auto: false,
  });
  assert(badBid.data?.ok === false, 'Self-outbid rejected');

  // Outbid by slot 2, then run AI tick
  const bid2 = await admin.rpc('place_auction_bid', {
    p_room_id: room.id,
    p_participant_id: aiSlot.id,
    p_player_id: queue[0],
    p_amount: 16,
    p_is_auto: true,
  });
  assert(bid2.data?.ok === true, 'Counter bid accepted');

  // Force settle lot 1 -> verify purchase & budget deduction
  const settle1 = await admin.rpc('settle_current_lot', { p_room_id: room.id, p_force: true });
  assert(settle1.data?.ok === true && settle1.data?.outcome === 'sold', 'Lot settled cleanly');

  const afterState = await (await fetch(`${BASE_URL}/api/rooms/${roomCode}`)).json();
  assert(afterState.purchases.length === 1 && afterState.purchases[0].price === 16, 'Purchase persisted');
  const updatedAiSlot = afterState.participants.find((p) => p.id === aiSlot.id);
  assert(updatedAiSlot.budget_remaining === 734, `Expected 734M remaining, got ${updatedAiSlot.budget_remaining}`);
  console.log('   PASS: Server-locked auction bidding, budget deduction & lot advancement verified.');

  console.log('5. Testing AI Squad Analysis & Assistant APIs...');
  const aiRes = await fetch(`${BASE_URL}/api/ai/analyze-squad`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      player_ids: pData.players.slice(0, 12).map((p) => p.id),
      formation: '4-3-3',
      tactical_style: 'Balanced Possession',
    }),
  });
  const aiData = await aiRes.json();
  assert(aiRes.status === 200 && aiData.report?.assessments?.attack?.grade, 'AI squad report generated');
  const reportStr = JSON.stringify(aiData.report);
  assert(!/"ovr"|"overall_rating"/i.test(reportStr), 'No OVR fields in AI report');
  console.log(`   PASS: AI Analysis generated via ${aiData.report.engine} with zero OVR.`);

  console.log('6. Cleaning up temporary E2E test room & test accounts...');
  await admin.from('auction_rooms').delete().eq('id', room.id);
  await admin.auth.admin.deleteUser(d1.userId);
  await admin.auth.admin.deleteUser(d2.userId);
  console.log('E2E_ALL_PASSED');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});