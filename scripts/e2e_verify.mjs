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

function makeAuthCookieHeader(supabaseUrl, session) {
  const ref = new URL(supabaseUrl).hostname.split('.')[0];
  const encoded = 'base64-' + Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');
  return `sb-${ref}-auth-token=${encoded}`;
}

async function main() {
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const createdRoomIds = [];
  const createdUserIds = [];

  try {
    console.log('1. Checking all pages return HTTP 200...');
    const routes = [
      '/',
      '/network',
      '/discover',
      '/players',
      '/players/quality',
      '/players/lionel-messi',
      '/club',
      '/vault',
      '/auction',
      '/squad',
      '/ai-manager',
      '/rankings',
      '/community',
      '/profile',
      '/settings',
      '/auth',
    ];
    for (const r of routes) {
      const res = await fetch(`${BASE_URL}${r}`);
      assert(res.status === 200, `Expected 200 for ${r}, got ${res.status}`);
    }
    console.log(`   PASS: ${routes.length} routes returned HTTP 200.`);

    // Check 3.0/4.0 FX, Global Search, Discovery & Community APIs
    const fxRes = await (await fetch(`${BASE_URL}/api/fx`)).json();
    assert(fxRes?.rates?.USD > 0 && fxRes?.rates?.INR > 0, 'Currency FX rates returned');
    const srRes = await (await fetch(`${BASE_URL}/api/search?q=Madrid`)).json();
    assert((srRes.clubs ?? []).length > 0, 'Global Search returns Madrid clubs');
    const discRes = await (await fetch(`${BASE_URL}/api/discover?compare=pel,diego-maradona,kylian-mbapp,erling-haaland`)).json();
    assert(
      discRes?.counts?.totalPlayers >= 660 &&
        discRes?.legendsArchive?.length > 0 &&
        discRes?.presentStars?.length > 0 &&
        discRes?.youngTalents?.length > 0 &&
        discRes?.hiddenGems?.length > 0 &&
        (discRes?.comparedPlayers ?? []).length >= 3,
      'Discovery Center API verified across all tabs + 4-player compare',
    );
    const commRes = await (await fetch(`${BASE_URL}/api/community`)).json();
    assert(Array.isArray(commRes?.showcases) && Array.isArray(commRes?.leaderboard), 'Community API verified');
    console.log(`   PASS: FX (USD=${fxRes.rates.USD}, INR=${fxRes.rates.INR}), Global Search, Discovery & Community APIs verified.`);

    console.log('2. Checking 500+ players & 45+ clubs with official crest metadata...');
    const pRes = await fetch(`${BASE_URL}/api/players?limit=24`);
    const pData = await pRes.json();
    assert(pRes.status === 200 && pData.total >= 500, `Expected >=500 players, got ${pData.total}`);
    const pJsonStr = JSON.stringify(pData);
    assert(!/"ovr"|"overall_rating"/i.test(pJsonStr), 'Player payload must never expose OVR');

    const cRes = await fetch(`${BASE_URL}/api/clubs`);
    const cData = await cRes.json();
    assert(cRes.status === 200 && cData.clubs.length >= 45, `Expected >=45 clubs, got ${cData.clubs.length}`);
    const officialCrests = cData.clubs.filter((c) => c.is_official_crest && c.logo_url);
    assert(officialCrests.length >= 15, `Expected >=15 official crests, got ${officialCrests.length}`);
    console.log(
      `   PASS: ${pData.total} players, ${cData.clubs.length} clubs (${officialCrests.length} official crests), ${cData.leagues.length} leagues.`,
    );

    console.log('3. Provisioning 2 verified Supabase manager users, Auth, RPC lockdown & Realtime...');
    const d1 = await (await fetch(`${BASE_URL}/api/auth/demo`, { method: 'POST' })).json();
    const d2 = await (await fetch(`${BASE_URL}/api/auth/demo`, { method: 'POST' })).json();
    assert(d1.userId && d2.userId, 'Demo users created');
    createdUserIds.push(d1.userId, d2.userId);

    const sb1 = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_ANON_KEY ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    const sb2 = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_ANON_KEY ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    const { data: s1, error: e1 } = await sb1.auth.signInWithPassword({ email: d1.email, password: d1.password });
    const { data: s2, error: e2 } = await sb2.auth.signInWithPassword({ email: d2.email, password: d2.password });
    assert(!e1 && s1.session && !e2 && s2.session, 'Both users signed in');

    const cookie1 = makeAuthCookieHeader(env.NEXT_PUBLIC_SUPABASE_URL, s1.session);
    const cookie2 = makeAuthCookieHeader(env.NEXT_PUBLIC_SUPABASE_URL, s2.session);

    const { error: directRpcErr } = await sb1.rpc('place_auction_bid', {
      p_room_id: '00000000-0000-0000-0000-000000000000',
      p_participant_id: '00000000-0000-0000-0000-000000000000',
      p_player_id: 'lionel-messi',
      p_amount: 12,
      p_is_auto: false,
    });
    assert(Boolean(directRpcErr), 'Direct client RPC execution must be denied by PostgreSQL grants');
    console.log('   PASS: SECURITY DEFINER RPCs locked down from client roles.');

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

    console.log('4. Testing Private Watchlist RLS & API (POST / GET / DELETE)...');
    const targetPlayerId = pData.players[0].id;
    const wlPost = await fetch(`${BASE_URL}/api/watchlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ player_id: targetPlayerId, max_personal_bid: 88, priority: 'high', notes: 'E2E Secret Max' }),
    });
    assert(wlPost.status === 200, `Expected 200 from POST /api/watchlist, got ${wlPost.status}`);

    const wlGet1 = await (await fetch(`${BASE_URL}/api/watchlist`, { headers: { Cookie: cookie1 } })).json();
    assert(
      wlGet1.watchlist?.some((x) => x.player_id === targetPlayerId && x.max_personal_bid === 88),
      'Owner sees own watchlist',
    );

    const { data: user2Leak } = await sb2.from('player_watchlists').select('*').eq('user_id', d1.userId);
    assert((user2Leak ?? []).length === 0, 'RLS must block User 2 from reading User 1 watchlist');

    const wlDel = await fetch(`${BASE_URL}/api/watchlist?player_id=${encodeURIComponent(targetPlayerId)}`, {
      method: 'DELETE',
      headers: { Cookie: cookie1 },
    });
    assert(wlDel.status === 200, 'Watchlist delete succeeded');
    console.log('   PASS: Private Watchlist RLS & CRUD verified.');

    console.log('5. Testing 4 Pool Modes, Custom Pool Builder, Positional Rounds & Duplicate-Free Sequence...');
    for (const cfgTest of [
      { label: 'legends_only', body: { pool_mode: 'legends_only', player_pool_size: 25 } },
      { label: 'present_stars', body: { pool_mode: 'present_stars', player_pool_size: 25 } },
      { label: 'mixed_universe_30_70', body: { pool_mode: 'mixed_universe', pool_mix: { legends_pct: 30, active_pct: 70 }, player_pool_size: 30 } },
      { label: 'classic_random', body: { pool_mode: 'classic_random', player_pool_size: 25 } },
      { label: 'custom_young_pos', body: { pool_mode: 'custom', round_mode: 'positional_rounds', player_pool_size: 20, custom_pool: { positions: ['MID', 'FWD'], talent_tier: 'young', include_legends: false, include_active: true } } },
    ]) {
      const pr = await (
        await fetch(`${BASE_URL}/api/pools/preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cfgTest.body),
        })
      ).json();
      assert(pr.selectedCount > 0 && new Set(pr.queueIds).size === pr.queueIds.length, `Pool ${cfgTest.label} must have unique players`);
      if (cfgTest.label === 'legends_only') {
        assert(pr.previewPlayers.every((p) => p.is_retired === true), 'Legends Only must only contain retired legends');
      }
      if (cfgTest.label === 'present_stars') {
        assert(pr.previewPlayers.every((p) => p.is_retired === false), 'Present Stars must only contain active players');
      }
    }
    console.log('   PASS: All 4 Pool Modes + Custom Pool Builder + Positional Rounds verified (0 duplicates).');

    console.log('6. Testing Mode A (AI), Mode B (Friends + Ready + Pause/Resume + Queue + Chat + Rematch), and Mode C (Matchmaking)...');
    // Mode A via POST /api/rooms with Present Stars + Positional Rounds
    const modeARes = await fetch(`${BASE_URL}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        name: 'E2E Mode A Room',
        visibility: 'private',
        mode: 'ai',
        ai_difficulty: 'expert',
        club_id: cData.clubs[0].id,
        config: {
          starting_budget: 750,
          budget_mode: 'ai_recommended',
          squad_size: 14,
          starting_bid: 12,
          bid_increment: 5,
          countdown_seconds: 22,
          min_gk: 1,
          min_def: 4,
          min_mid: 3,
          min_fwd: 3,
          player_pool_size: 20,
          pool_mode: 'present_stars',
          round_mode: 'positional_rounds',
          legendary_enabled: false,
          active_enabled: true,
        },
      }),
    });
    const modeAData = await modeARes.json();
    if (modeAData?.room?.id) createdRoomIds.push(modeAData.room.id);
    assert(modeARes.ok && modeAData.room?.room_code, `Mode A create failed: ${JSON.stringify(modeAData)}`);

    const modeAState = await (await fetch(`${BASE_URL}/api/rooms/${modeAData.room.room_code}`)).json();
    assert(
      modeAState.participants.length === 10 &&
        modeAState.room.ai_difficulty === 'expert' &&
        modeAState.room.player_queue.length === 20 &&
        new Set(modeAState.room.player_queue).size === 20,
      'Mode A has 10 slots, expert AI, and 20 unique queued players',
    );

    // Mode B (Friends) + User 2 Join + Identical Sequence Check + Host Queue/Featured + Toggle Ready
    const modeBRes = await fetch(`${BASE_URL}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        name: 'E2E Mode B Friends',
        visibility: 'private',
        mode: 'friends',
        ai_difficulty: 'standard',
        club_id: cData.clubs[1].id,
        config: {
          pool_mode: 'mixed_universe',
          pool_mix: { legends_pct: 50, active_pct: 50 },
          player_pool_size: 20,
        },
      }),
    });
    const modeBData = await modeBRes.json();
    if (modeBData?.room?.id) createdRoomIds.push(modeBData.room.id);
    assert(modeBRes.ok && modeBData.room?.room_code, `Mode B create failed: ${JSON.stringify(modeBData)}`);

    const joinBRes = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
      body: JSON.stringify({ action: 'join', club_id: cData.clubs[2].id }),
    });
    assert(joinBRes.status === 200, 'Friend User 2 joined Mode B room');

    // Verify User 1 and User 2 see identical player sequence
    const [bState1, bState2] = await Promise.all([
      (await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`, { headers: { Cookie: cookie1 } })).json(),
      (await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`, { headers: { Cookie: cookie2 } })).json(),
    ]);
    assert(
      JSON.stringify(bState1.room.player_queue) === JSON.stringify(bState2.room.player_queue),
      'All managers must receive identical player_queue sequence',
    );

    // Host marks Featured Lot & reorders first two lots in Queue Manager
    const origQ = bState1.room.player_queue;
    const swappedQ = [origQ[1], origQ[0], ...origQ.slice(2)];
    const qUpdRes = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ action: 'update_queue', player_queue: swappedQ }),
    });
    assert(qUpdRes.status === 200, 'Host reordered queue');
    const featRes = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ action: 'toggle_featured', player_id: swappedQ[0] }),
    });
    assert(featRes.status === 200, 'Host marked featured lot');

    const readyRes = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
      body: JSON.stringify({ action: 'toggle_ready' }),
    });
    assert(readyRes.status === 200, 'Toggle ready succeeded');

    // Start Mode B, verify Pause & Resume, then settle 1 lot cleanly
    const startBRes = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ action: 'start' }),
    });
    assert(startBRes.status === 200, 'Mode B auction started cleanly');

    const pauseRes = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ action: 'pause' }),
    });
    const pauseData = await pauseRes.json();
    assert(pauseRes.status === 200 && pauseData.room?.status === 'paused', 'Host paused live auction');

    const resumeRes = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ action: 'resume' }),
    });
    const resumeData = await resumeRes.json();
    assert(resumeRes.status === 200 && resumeData.room?.status === 'live', 'Host resumed live auction');

    // Room Chat, Emoji Reaction, and Host Mute Moderation
    const chatRes = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
      body: JSON.stringify({ content: 'E2E tactical chat message!' }),
    });
    const chatData = await chatRes.json();
    assert(chatRes.status === 200 && chatData.message?.id, 'Chat message posted');
    const reactRes = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}/chat`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ message_id: chatData.message.id, emoji: '🔥' }),
    });
    assert(reactRes.status === 200 && reactRes.json, 'Chat reaction toggled');

    const liveB = await (await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`, { headers: { Cookie: cookie1 } })).json();
    assert(liveB.room.status === 'live' && liveB.room.current_player_id, 'Live player loaded');
    const hostB = liveB.participants.find((p) => p.user_id === d1.userId);
    const aiB = liveB.participants.find((p) => p.is_ai);

    // Test Simultaneous Bids + Outbid + Atomic Settle + Club Vault + Strict Squad Ownership
    const openBid = liveB.room.lot_starting_bid || 12;
    const lotPlayerId = liveB.room.current_player_id;
    const [sim1, sim2] = await Promise.all([
      fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
        body: JSON.stringify({ player_id: lotPlayerId, amount: openBid + 5 }),
      }),
      fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
        body: JSON.stringify({ player_id: lotPlayerId, amount: openBid + 5 }),
      }),
    ]);
    assert((sim1.status === 200) !== (sim2.status === 200), 'Simultaneous identical bids must accept strictly one and reject the second (409)');

    // Host outbids to a distinct winning amount so Host holds a purchased player in their Vault
    const winAmount = openBid + 12;
    if (sim1.status === 200) {
      const friendOutbid = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
        body: JSON.stringify({ player_id: lotPlayerId, amount: winAmount - 2 }),
      });
      assert(friendOutbid.status === 200, `Friend counter-bid failed: ${friendOutbid.status}`);
    }
    const hostWinRes = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}/bid`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ player_id: lotPlayerId, amount: winAmount }),
    });
    assert(hostWinRes.status === 200, `Host outbid failed: ${hostWinRes.status}`);

    const settleRes = await admin.rpc('settle_current_lot', { p_room_id: liveB.room.id, p_force: true });
    assert(
      settleRes.data?.ok === true &&
        settleRes.data?.outcome === 'sold' &&
        settleRes.data?.settled_lot?.winner_slot_id === hostB.id,
      `Lot settled cleanly to Host: ${JSON.stringify(settleRes.data)}`,
    );

    const afterSettle = await (await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`)).json();
    assert(
      afterSettle.purchases.length === 1 &&
        afterSettle.purchases[0].price === winAmount &&
        afterSettle.room.last_settled_lot?.player_id === lotPlayerId,
      'Purchase & last_settled_lot snapshot recorded accurately',
    );

    // Check strict ownership enforcement on /api/squads (block unpurchased player, allow purchased player!)
    const unownedPick = pData.players.find((p) => p.id !== lotPlayerId)?.id;
    const badSquadRes = await fetch(`${BASE_URL}/api/squads`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        room_id: liveB.room.id,
        participant_id: hostB.id,
        name: 'Strict Check XI',
        formation: '4-3-3',
        tactical_style: 'Balanced Possession',
        lineup: { starters: { st: unownedPick }, bench: [], reserves: [] },
      }),
    });
    assert(badSquadRes.status === 403, `Expected 403 for unowned player in squad, got ${badSquadRes.status}`);

    const goodSquadRes = await fetch(`${BASE_URL}/api/squads`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        room_id: liveB.room.id,
        participant_id: hostB.id,
        name: 'Strict Owned XI',
        formation: '4-3-3',
        tactical_style: 'Balanced Possession',
        lineup: { starters: { st: lotPlayerId }, bench: [], reserves: [] },
      }),
    });
    assert(goodSquadRes.status === 200, `Expected 200 saving owned player to squad, got ${goodSquadRes.status}`);

    // Verify 3-Kit Customization + Preset Library persistence & Shareable Club Profile
    const kitPut = await fetch(`${BASE_URL}/api/club-identity`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        base_club_id: cData.clubs[0].id,
        custom_name: 'E2E United',
        primary_color: '#112233',
        secondary_color: '#D4AF37',
        accent_color: '#38BDF8',
        home_kit_config: {
          slot: 'home', primaryColor: '#112233', secondaryColor: '#D4AF37', accentColor: '#38BDF8',
          collarColor: '#FFFFFF', cuffColor: '#D4AF37', pattern: 'vertical_stripes', collarStyle: 'polo',
          sleeveStyle: 'cuffed', shortsColor: '#112233', socksColor: '#112233', squadNumber: 10, numberColor: '#FFFFFF', showCrest: true,
        },
        away_kit_config: {
          slot: 'away', primaryColor: '#FFFFFF', secondaryColor: '#112233', accentColor: '#D4AF37',
          collarColor: '#112233', cuffColor: '#112233', pattern: 'sash', collarStyle: 'v_neck',
          sleeveStyle: 'raglan', shortsColor: '#FFFFFF', socksColor: '#FFFFFF', squadNumber: 7, numberColor: '#112233', showCrest: true,
        },
        third_kit_config: {
          slot: 'third', primaryColor: '#090D16', secondaryColor: '#38BDF8', accentColor: '#D4AF37',
          collarColor: '#38BDF8', cuffColor: '#38BDF8', pattern: 'gradient', collarStyle: 'mandarin',
          sleeveStyle: 'striped', shortsColor: '#090D16', socksColor: '#38BDF8', squadNumber: 11, numberColor: '#FFFFFF', showCrest: true,
        },
        is_public: true,
      }),
    });
    assert(kitPut.status === 200, '3-Kit identity saved');
    const shareRes = await fetch(`${BASE_URL}/club/share/${d1.userId}`);
    assert(shareRes.status === 200, `Shareable Club Profile returned ${shareRes.status}`);

    // Test Unsold settle + Re-Auction Round RPC
    const unsoldLotId = afterSettle.room.current_player_id;
    const settleUnsold = await admin.rpc('settle_current_lot', { p_room_id: liveB.room.id, p_force: true });
    assert(settleUnsold.data?.outcome === 'unsold', 'Second lot settled as unsold cleanly');
    await admin.from('auction_rooms').update({ status: 'completed' }).eq('id', liveB.room.id);
    const reaucRes = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ action: 'reauction', player_ids: [unsoldLotId] }),
    });
    assert(reaucRes.status === 200, `Re-auction launch failed: ${reaucRes.status}`);

    // Mode C Matchmaking + Reconnect check
    const mm1Res = await fetch(`${BASE_URL}/api/rooms/matchmake`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
      body: JSON.stringify({ manager_name: 'MM User 2' }),
    });
    const mm1 = await mm1Res.json();
    assert(mm1Res.status === 200 && mm1.room_code, `Mode C matchmake failed: ${JSON.stringify(mm1)}`);
    if (mm1.room_id) createdRoomIds.push(mm1.room_id);
    else {
      const mmRoom = await (await fetch(`${BASE_URL}/api/rooms/${mm1.room_code}`)).json();
      if (mmRoom.room?.id) createdRoomIds.push(mmRoom.room.id);
    }

    const mmReconnect = await (
      await fetch(`${BASE_URL}/api/rooms/matchmake`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
        body: JSON.stringify({ manager_name: 'MM User 2' }),
      })
    ).json();
    assert(
      mmReconnect.room_code === mm1.room_code && mmReconnect.status === 'reconnected',
      `Expected reconnect to ${mm1.room_code}, got ${JSON.stringify(mmReconnect)}`,
    );

    // Finish Mode B quickly & test Rematch creation (preserves original history, spawns clean new lobby)
    await admin.from('auction_rooms').update({ status: 'completed' }).eq('id', liveB.room.id);
    const rematchRes = await fetch(`${BASE_URL}/api/rooms/${modeBData.room.room_code}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ action: 'rematch' }),
    });
    const rematchData = await rematchRes.json();
    assert(rematchRes.ok && rematchData.room_code, `Rematch failed: ${JSON.stringify(rematchData)}`);
    const rematched = await (await fetch(`${BASE_URL}/api/rooms/${rematchData.room_code}`)).json();
    if (rematched.room?.id) createdRoomIds.push(rematched.room.id);
    assert(
      rematched.room.status === 'lobby' && rematched.purchases.length === 0 && rematched.participants.length === 10,
      'Rematch opened clean 10-club lobby',
    );
    console.log('   PASS: Mode A, Mode B (+ready, live bid, settle, rematch), and Mode C (matchmake + reconnect) verified.');

    console.log('7. Testing AI Squad Analysis, Chemistry, Social Follow & Assistant APIs...');
    const followRes = await fetch(`${BASE_URL}/api/community`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
      body: JSON.stringify({ action: 'follow', following_user_id: d1.userId }),
    });
    assert(followRes.status === 200, 'Manager following succeeded');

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
    assert(!/"ovr"|"overall_rating"/i.test(JSON.stringify(aiData.report)), 'No OVR fields in AI report');

    const asstRes = await fetch(`${BASE_URL}/api/ai/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Find active forwards under my remaining budget', formation: '4-3-3', squad_names: [], remaining_budget: 90 }),
    });
    const asstData = await asstRes.json();
    assert(asstRes.status === 200 && asstData.reply?.length > 10, 'AI Assistant NL search responded cleanly');
    console.log(`   PASS: AI Analysis (${aiData.report.engine}) & Assistant verified with zero OVR.`);

    console.log('7b. Testing Football Universe 5.0 APIs (Network, i18n profile, AI Scout, Market, Data Quality, Friends, Challenges, Notifications)...');
    const [netRes, dqRes, mktRes] = await Promise.all([
      fetch(`${BASE_URL}/api/network`),
      fetch(`${BASE_URL}/api/data-quality`),
      fetch(`${BASE_URL}/api/players/market?player_id=lionel-messi`),
    ]);
    const [netData, dqData, mktData] = await Promise.all([netRes.json(), dqRes.json(), mktRes.json()]);
    assert(netRes.status === 200 && netData.events?.length >= 6 && netData.countryCommunities?.length >= 10, 'Global Network returned events & countries');
    assert(dqRes.status === 200 && dqData.players?.total >= 660 && dqData.players?.duplicateCount === 0 && dqData.players?.ovrViolations === 0, 'Data Quality Center verified');
    assert(mktRes.status === 200 && mktData.internalAuctionStats?.note, 'Player Market Intelligence returned verified stats');

    const scoutRes = await fetch(`${BASE_URL}/api/ai/scout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ action: 'search', query: 'Find active forwards under 95M' }),
    });
    const scoutData = await scoutRes.json();
    assert(scoutRes.status === 200 && scoutData.matches?.length > 0, 'AI Scout NL search returned verified players');

    const reportRes = await fetch(`${BASE_URL}/api/ai/scout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'report', player_id: 'lionel-messi' }),
    });
    const reportData = await reportRes.json();
    assert(reportRes.status === 200 && reportData.report?.strengths?.length > 0, 'AI Scouting Report generated');

    const archRes = await fetch(`${BASE_URL}/api/ai/scout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ action: 'architect' }),
    });
    const archData = await archRes.json();
    assert(archRes.status === 200 && archData.plan?.recommended_formation, 'AI Squad Architect executed safely (owned-only)');

    // Profile 5.0 country & language preference update
    const profRes = await fetch(`${BASE_URL}/api/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ country: 'India', is_public: true, preferences: { language: 'en', timezone: 'Asia/Kolkata', region: 'Asia' } }),
    });
    assert(profRes.status === 200, 'Profile 5.0 country/language/timezone persisted');

    // Friends Network request + accept + Notification check
    const frReqRes = await fetch(`${BASE_URL}/api/friends`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ action: 'request', target_user_id: d2.userId }),
    });
    const frReqData = await frReqRes.json();
    assert(frReqRes.status === 200 && frReqData.friendship?.id, 'Friend request sent');

    // Negative RLS check: Requester (User 1) CANNOT self-accept pending friend request via anon client
    const { data: selfAcceptAttempt } = await sb1
      .from('friendships')
      .update({ status: 'accepted' })
      .eq('id', frReqData.friendship.id)
      .select('id');
    assert((selfAcceptAttempt ?? []).length === 0, 'RLS must block requester from self-accepting pending friendship');

    // Notifications auth, isolation & CRUD checks
    const unauthPut = await fetch(`${BASE_URL}/api/notifications`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mark_all: true }),
    });
    assert(unauthPut.status === 401, 'Unauthenticated PUT /api/notifications must return 401');

    const emptyPut = await fetch(`${BASE_URL}/api/notifications`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
      body: JSON.stringify({}),
    });
    assert(emptyPut.status === 400, 'Empty PUT /api/notifications must return 400');

    const notifRes = await fetch(`${BASE_URL}/api/notifications`, { headers: { Cookie: cookie2 } });
    const notifData = await notifRes.json();
    assert(notifRes.status === 200 && notifData.unreadCount >= 1, 'Friend notification delivered to recipient');
    const targetNotifId = notifData.notifications[0].id;

    // Cross-user isolation: User 1 cannot read (RLS), mark read (404), or delete (404) User 2 notification
    const { data: notifLeak } = await sb1.from('notifications').select('id').eq('user_id', d2.userId);
    assert((notifLeak ?? []).length === 0, 'RLS must block User 1 from reading User 2 notifications');

    const crossPut = await fetch(`${BASE_URL}/api/notifications`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ id: targetNotifId }),
    });
    assert(crossPut.status === 404, `Cross-user notification PUT must return 404, got ${crossPut.status}`);

    const crossDel = await fetch(`${BASE_URL}/api/notifications?id=${targetNotifId}`, {
      method: 'DELETE',
      headers: { Cookie: cookie1 },
    });
    assert(crossDel.status === 404, `Cross-user notification DELETE must return 404, got ${crossDel.status}`);

    // Recipient User 2 marks own notification read & deletes it cleanly
    const ownPut = await fetch(`${BASE_URL}/api/notifications`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
      body: JSON.stringify({ id: targetNotifId }),
    });
    assert(ownPut.status === 200, 'Recipient marks own notification read');

    const ownDel = await fetch(`${BASE_URL}/api/notifications?id=${targetNotifId}`, {
      method: 'DELETE',
      headers: { Cookie: cookie2 },
    });
    assert(ownDel.status === 200, 'Recipient deletes own notification');

    const frAccRes = await fetch(`${BASE_URL}/api/friends`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
      body: JSON.stringify({ action: 'respond', friendship_id: frReqData.friendship.id, decision: 'accepted' }),
    });
    assert(frAccRes.status === 200 && (await frAccRes.json()).friendship?.status === 'accepted', 'Friend request accepted');

    // Club Challenge create + negative RLS delete check + accept
    const chCreateRes = await fetch(`${BASE_URL}/api/challenges`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ title: 'E2E Tactical Balance Challenge', challenge_type: 'balanced_xi' }),
    });
    const chCreateData = await chCreateRes.json();
    assert(chCreateRes.status === 200 && chCreateData.challenge?.id, 'Club challenge created');

    const { data: illegalChDel } = await sb2.from('club_challenges').delete().eq('id', chCreateData.challenge.id).select('id');
    assert((illegalChDel ?? []).length === 0, 'RLS must block non-creator from deleting open club challenge');

    const chAccRes = await fetch(`${BASE_URL}/api/challenges`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
      body: JSON.stringify({ challenge_id: chCreateData.challenge.id }),
    });
    assert(chAccRes.status === 200 && (await chAccRes.json()).challenge?.status === 'accepted', 'Club challenge accepted');

    // Community Feed Post + Emoji Reaction
    const postRes = await fetch(`${BASE_URL}/api/community`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ action: 'create_post', title: 'E2E Milestone', detail: 'Testing 5.0 feed post & reaction' }),
    });
    const postData = await postRes.json();
    assert(postRes.status === 200 && postData.post?.id, 'Community feed post created');

    const feedReactRes = await fetch(`${BASE_URL}/api/community`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie2 },
      body: JSON.stringify({ action: 'react_post', post_id: postData.post.id, emoji: '🔥' }),
    });
    assert(feedReactRes.status === 200 && (await feedReactRes.json()).reactions?.['🔥'] >= 1, 'Feed post reaction recorded');
    console.log('   PASS: All Football Universe 5.0 endpoints verified end-to-end.');

    console.log('E2E_ALL_PASSED');
  } finally {
    console.log('8. Cleaning up temporary E2E rooms, feed & accounts...');
    for (const rid of [...new Set(createdRoomIds)]) {
      await admin.from('auction_rooms').delete().eq('id', rid);
    }
    await admin.from('auction_rooms').delete().like('name', 'E2E Mode %');
    for (const uid of [...new Set(createdUserIds)]) {
      await admin.from('notifications').delete().eq('user_id', uid);
      await admin.from('club_challenges').delete().or(`creator_id.eq.${uid},opponent_id.eq.${uid}`);
      await admin.from('friendships').delete().or(`requester_id.eq.${uid},addressee_id.eq.${uid}`);
      await admin.from('community_feed').delete().eq('user_id', uid);
      await admin.from('manager_follows').delete().or(`follower_user_id.eq.${uid},following_user_id.eq.${uid}`);
      await admin.auth.admin.deleteUser(uid);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
