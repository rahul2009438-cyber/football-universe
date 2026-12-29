import concurrent.futures
import json
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

from fetch_and_seed import load_env, slugify, supabase_upsert

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = BASE_DIR / ".env.local"
REPORT_PATH = BASE_DIR / "scripts" / "world_clubs_report.json"

HDR = {"User-Agent": "FootballUniverse2/2.0 (https://github.com/rahul2009438-cyber/football-universe)"}

def fetch_json(url: str, timeout=25):
    req = urllib.request.Request(url, headers=HDR)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))

def normalize_key(name: str) -> str:
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"\b(f\.?c\.?|c\.?f\.?|s\.?c\.?|a\.?c\.?|c\.?d\.?|s\.?d\.?|u\.?d\.?|r\.?c\.?d\.?|s\.?s\.?c\.?|s\.?l\.?|s\.?e\.?|c\.?r\.?|c\.?a\.?|a\.?f\.?c\.?|f\.?k\.?|s\.?k\.?|i\.?f\.?|b\.?k\.?|v\.?f\.?b\.?|t\.?s\.?v\.?|s\.?v\.?|1\.\s*|real club deportivo|clube de regatas|club atletico|sporting clube)\b", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s

def make_short_code(name: str) -> str:
    skip = {"fc", "cf", "sc", "ac", "cd", "ud", "fk", "sk", "bk", "if", "sv", "afc", "rcd", "ssc", "de", "la", "el", "al", "united", "city"}
    words = [re.sub(r"[^A-Za-z0-9]", "", w) for w in name.split()]
    sig = [w for w in words if w and w.lower() not in skip]
    if not sig:
        sig = [w for w in words if w]
    if len(sig) >= 3:
        code = "".join(w[0] for w in sig[:3]).upper()
    elif len(sig) == 2:
        code = (sig[0][:2] + sig[1][0]).upper()
    elif len(sig) == 1:
        code = sig[0][:3].upper()
    else:
        code = "CLB"
    return code[:4]

# Palette colors derived deterministically by division/club aesthetic when not manually specified
PALETTES = [
    ("#DC2626", "#FFFFFF", "#FACC15"),
    ("#1D4ED8", "#FFFFFF", "#38BDF8"),
    ("#0F172A", "#FACC15", "#38BDF8"),
    ("#047857", "#FFFFFF", "#FDE047"),
    ("#7C3AED", "#FFFFFF", "#F472B6"),
    ("#B91C1C", "#111827", "#F59E0B"),
    ("#0369A1", "#E0F2FE", "#FACC15"),
    ("#D97706", "#111827", "#FFFFFF"),
]

# Complete world divisions catalog (Tier 1 & Tier 2 European + Americas + Asia/Oceania + Africa + Classics)
WORLD_LEAGUES = [
    # UEFA Tier 1 (Top 25 European leagues)
    {"id": "premier-league", "name": "Premier League", "country": "England", "confederation": "UEFA", "tier": 1, "logo_code": "EPL"},
    {"id": "la-liga", "name": "LaLiga EA Sports", "country": "Spain", "confederation": "UEFA", "tier": 1, "logo_code": "LAL"},
    {"id": "serie-a", "name": "Serie A Enilive", "country": "Italy", "confederation": "UEFA", "tier": 1, "logo_code": "SA"},
    {"id": "bundesliga", "name": "Bundesliga", "country": "Germany", "confederation": "UEFA", "tier": 1, "logo_code": "BUN"},
    {"id": "ligue-1", "name": "Ligue 1 McDonald's", "country": "France", "confederation": "UEFA", "tier": 1, "logo_code": "L1"},
    {"id": "primeira-liga", "name": "Liga Portugal", "country": "Portugal", "confederation": "UEFA", "tier": 1, "logo_code": "POR"},
    {"id": "eredivisie", "name": "Eredivisie", "country": "Netherlands", "confederation": "UEFA", "tier": 1, "logo_code": "ERE"},
    {"id": "jupiler-pro", "name": "Jupiler Pro League", "country": "Belgium", "confederation": "UEFA", "tier": 1, "logo_code": "JPL"},
    {"id": "super-lig", "name": "Süper Lig", "country": "Turkey", "confederation": "UEFA", "tier": 1, "logo_code": "TUR"},
    {"id": "scottish-prem", "name": "Scottish Premiership", "country": "Scotland", "confederation": "UEFA", "tier": 1, "logo_code": "SCO"},
    {"id": "austria-bundesliga", "name": "Austrian Bundesliga", "country": "Austria", "confederation": "UEFA", "tier": 1, "logo_code": "AUT"},
    {"id": "swiss-super-league", "name": "Swiss Super League", "country": "Switzerland", "confederation": "UEFA", "tier": 1, "logo_code": "SUI"},
    {"id": "danish-superliga", "name": "Danish Superliga", "country": "Denmark", "confederation": "UEFA", "tier": 1, "logo_code": "DEN"},
    {"id": "eliteserien", "name": "Eliteserien", "country": "Norway", "confederation": "UEFA", "tier": 1, "logo_code": "NOR"},
    {"id": "allsvenskan", "name": "Allsvenskan", "country": "Sweden", "confederation": "UEFA", "tier": 1, "logo_code": "SWE"},
    {"id": "ekstraklasa", "name": "PKO BP Ekstraklasa", "country": "Poland", "confederation": "UEFA", "tier": 1, "logo_code": "POL"},
    {"id": "super-league-greece", "name": "Super League Greece", "country": "Greece", "confederation": "UEFA", "tier": 1, "logo_code": "GRE"},
    {"id": "hnl-croatia", "name": "SuperSport HNL", "country": "Croatia", "confederation": "UEFA", "tier": 1, "logo_code": "CRO"},
    {"id": "chance-liga", "name": "Chance Liga", "country": "Czech Republic", "confederation": "UEFA", "tier": 1, "logo_code": "CZE"},
    {"id": "romania-superliga", "name": "SuperLiga Romania", "country": "Romania", "confederation": "UEFA", "tier": 1, "logo_code": "ROU"},
    {"id": "serbia-superliga", "name": "Super liga Srbije", "country": "Serbia", "confederation": "UEFA", "tier": 1, "logo_code": "SRB"},
    {"id": "ukraine-premier", "name": "Ukrainian Premier League", "country": "Ukraine", "confederation": "UEFA", "tier": 1, "logo_code": "UKR"},
    {"id": "bulgaria-efbet", "name": "efbet First League", "country": "Bulgaria", "confederation": "UEFA", "tier": 1, "logo_code": "BUL"},
    {"id": "russia-premier", "name": "Russian Premier Liga", "country": "Russia", "confederation": "UEFA", "tier": 1, "logo_code": "RUS"},
    {"id": "israel-ligat", "name": "Ligat ha'Al", "country": "Israel", "confederation": "UEFA", "tier": 1, "logo_code": "ISR"},
    {"id": "champions-league", "name": "UEFA Continental Classics", "country": "Europe", "confederation": "UEFA", "tier": 1, "logo_code": "UCL"},
    # UEFA Tier 2 Divisions (just like EA FC / eFootball!)
    {"id": "efl-championship", "name": "EFL Championship", "country": "England", "confederation": "UEFA", "tier": 2, "logo_code": "CHA"},
    {"id": "laliga-2", "name": "LaLiga Hypermotion (Div 2)", "country": "Spain", "confederation": "UEFA", "tier": 2, "logo_code": "LL2"},
    {"id": "serie-b", "name": "Serie BKT", "country": "Italy", "confederation": "UEFA", "tier": 2, "logo_code": "SB"},
    {"id": "2-bundesliga", "name": "2. Bundesliga", "country": "Germany", "confederation": "UEFA", "tier": 2, "logo_code": "BL2"},
    {"id": "ligue-2", "name": "Ligue 2 BKT", "country": "France", "confederation": "UEFA", "tier": 2, "logo_code": "L2"},
    # CONMEBOL
    {"id": "brasileirao", "name": "Brasileirão Série A", "country": "Brazil", "confederation": "CONMEBOL", "tier": 1, "logo_code": "BRA"},
    {"id": "argentina-primera", "name": "Liga Profesional Argentina", "country": "Argentina", "confederation": "CONMEBOL", "tier": 1, "logo_code": "ARG"},
    {"id": "colombia-primera-a", "name": "Liga BetPlay DIMAYOR", "country": "Colombia", "confederation": "CONMEBOL", "tier": 1, "logo_code": "COL"},
    {"id": "chile-primera", "name": "Primera División Chile", "country": "Chile", "confederation": "CONMEBOL", "tier": 1, "logo_code": "CHI"},
    {"id": "uruguay-primera", "name": "Liga AUF Uruguaya", "country": "Uruguay", "confederation": "CONMEBOL", "tier": 1, "logo_code": "URU"},
    # CONCACAF
    {"id": "mls", "name": "Major League Soccer (MLS)", "country": "USA / Canada", "confederation": "CONCACAF", "tier": 1, "logo_code": "MLS"},
    {"id": "liga-mx", "name": "Liga BBVA MX", "country": "Mexico", "confederation": "CONCACAF", "tier": 1, "logo_code": "LMX"},
    # AFC / OFC
    {"id": "saudi-pro-league", "name": "ROSHN Saudi League", "country": "Saudi Arabia", "confederation": "AFC", "tier": 1, "logo_code": "SPL"},
    {"id": "j1-league", "name": "Meiji Yasuda J1 League", "country": "Japan", "confederation": "AFC", "tier": 1, "logo_code": "J1"},
    {"id": "k-league-1", "name": "Hana Bank K League 1", "country": "South Korea", "confederation": "AFC", "tier": 1, "logo_code": "KL1"},
    {"id": "isl", "name": "Indian Super League", "country": "India", "confederation": "AFC", "tier": 1, "logo_code": "ISL"},
    {"id": "chinese-super-league", "name": "Chinese Super League", "country": "China", "confederation": "AFC", "tier": 1, "logo_code": "CSL"},
    {"id": "qatar-stars-league", "name": "Qatar Stars League", "country": "Qatar", "confederation": "AFC", "tier": 1, "logo_code": "QSL"},
    {"id": "a-league", "name": "Isuzu UTE A-League", "country": "Australia / NZ", "confederation": "AFC", "tier": 1, "logo_code": "ALM"},
    # CAF
    {"id": "egyptian-pl", "name": "Egyptian Premier League", "country": "Egypt", "confederation": "CAF", "tier": 1, "logo_code": "EGY"},
    {"id": "sa-premiership", "name": "Betway Premiership", "country": "South Africa", "confederation": "CAF", "tier": 1, "logo_code": "PSL"},
    {"id": "botola-pro", "name": "Botola Pro Inwi", "country": "Morocco", "confederation": "CAF", "tier": 1, "logo_code": "BOT"},
    # Classics
    {"id": "legends-world", "name": "World Football Legends", "country": "Global", "confederation": "FIFA", "tier": 1, "logo_code": "LEG"},
]

LUUKHOPMAN_LEAGUE_MAP = {
    "England - Premier League": ("premier-league", "England"),
    "Spain - LaLiga": ("la-liga", "Spain"),
    "Italy - Serie A": ("serie-a", "Italy"),
    "Germany - Bundesliga": ("bundesliga", "Germany"),
    "France - Ligue 1": ("ligue-1", "France"),
    "Portugal - Liga Portugal": ("primeira-liga", "Portugal"),
    "Netherlands - Eredivisie": ("eredivisie", "Netherlands"),
    "Belgium - Jupiler Pro League": ("jupiler-pro", "Belgium"),
    "Türkiye - Süper Lig": ("super-lig", "Turkey"),
    "Scotland - Scottish Premiership": ("scottish-prem", "Scotland"),
    "Austria - Bundesliga": ("austria-bundesliga", "Austria"),
    "Switzerland - Super League": ("swiss-super-league", "Switzerland"),
    "Denmark - Superliga": ("danish-superliga", "Denmark"),
    "Norway - Eliteserien": ("eliteserien", "Norway"),
    "Sweden - Allsvenskan": ("allsvenskan", "Sweden"),
    "Poland - PKO BP Ekstraklasa": ("ekstraklasa", "Poland"),
    "Greece - Super League 1": ("super-league-greece", "Greece"),
    "Croatia - SuperSport HNL": ("hnl-croatia", "Croatia"),
    "Czech Republic - Chance Liga": ("chance-liga", "Czech Republic"),
    "Romania - SuperLiga": ("romania-superliga", "Romania"),
    "Serbia - Super liga Srbije": ("serbia-superliga", "Serbia"),
    "Ukraine - Premier Liga": ("ukraine-premier", "Ukraine"),
    "Bulgaria - efbet Liga": ("bulgaria-efbet", "Bulgaria"),
    "Russia - Premier Liga": ("russia-premier", "Russia"),
    "Israel - Ligat ha'Al": ("israel-ligat", "Israel"),
}

# Explicit alias mapping from Luukhopman filenames (or Wikipedia names) -> existing Supabase club IDs so zero duplicates occur!
EXISTING_CLUB_ALIASES = {
    "real madrid": "real-madrid",
    "fc barcelona": "barcelona",
    "barcelona": "barcelona",
    "atletico de madrid": "atletico-madrid",
    "atletico madrid": "atletico-madrid",
    "athletic bilbao": "athletic-bilbao",
    "athletic club": "athletic-bilbao",
    "manchester city": "man-city",
    "manchester united": "man-united",
    "liverpool": "liverpool",
    "liverpool fc": "liverpool",
    "arsenal": "arsenal",
    "arsenal fc": "arsenal",
    "chelsea": "chelsea",
    "chelsea fc": "chelsea",
    "tottenham hotspur": "tottenham",
    "newcastle united": "newcastle-united",
    "aston villa": "aston-villa",
    "bayern munich": "bayern-munich",
    "fc bayern munich": "bayern-munich",
    "borussia dortmund": "borussia-dortmund",
    "bayer 04 leverkusen": "bayer-leverkusen",
    "bayer leverkusen": "bayer-leverkusen",
    "rb leipzig": "rb-leipzig",
    "paris saint germain": "psg",
    "olympique marseille": "marseille",
    "olympique de marseille": "marseille",
    "as monaco": "as-monaco",
    "olympique lyon": "olympique-lyon",
    "olympique lyonnais": "olympique-lyon",
    "juventus": "juventus",
    "juventus fc": "juventus",
    "inter milan": "inter-milan",
    "ac milan": "ac-milan",
    "ssc napoli": "napoli",
    "napoli": "napoli",
    "as roma": "as-roma",
    "ajax amsterdam": "ajax",
    "afc ajax": "ajax",
    "psv eindhoven": "psv-eindhoven",
    "feyenoord rotterdam": "feyenoord",
    "feyenoord": "feyenoord",
    "sl benfica": "benfica",
    "fc porto": "fc-porto",
    "sporting cp": "sporting-cp",
    "celtic fc": "celtic-fc",
    "galatasaray": "galatasaray",
    "galatasaray sk": "galatasaray",
    "inter miami cf": "inter-miami",
    "inter miami": "inter-miami",
    "la galaxy": "la-galaxy",
    "los angeles galaxy": "la-galaxy",
    "club america": "club-america",
    "al nassr": "al-nassr",
    "al nassr fc": "al-nassr",
    "al hilal": "al-hilal",
    "al hilal sfc": "al-hilal",
    "cr flamengo": "flamengo",
    "flamengo": "flamengo",
    "se palmeiras": "palmeiras",
    "palmeiras": "palmeiras",
    "santos fc": "santos-fc",
    "boca juniors": "boca-juniors",
    "river plate": "river-plate",
    "club atletico river plate": "river-plate",
    "al ahly sc": "al-ahly",
    "mohun bagan super giant": "mohun-bagan",
    "mohun bagan sg": "mohun-bagan",
    "east bengal fc": "east-bengal",
    "east bengal": "east-bengal",
    "bengaluru fc": "bengaluru-fc",
    "vissel kobe": "vissel-kobe",
    "urawa red diamonds": "urawa-reds",
}

def clean_alias_key(text: str) -> str:
    s = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s

WIKIDATA_EXTRA_LEAGUES = [
    ("efl-championship", "Q19510", "England"),
    ("laliga-2", "Q35615", "Spain"),
    ("serie-b", "Q194052", "Italy"),
    ("2-bundesliga", "Q152665", "Germany"),
    ("ligue-2", "Q217374", "France"),
    ("mls", "Q18543", "USA / Canada"),
    ("liga-mx", "Q764690", "Mexico"),
    ("brasileirao", "Q206813", "Brazil"),
    ("argentina-primera", "Q223170", "Argentina"),
    ("colombia-primera-a", "Q1033349", "Colombia"),
    ("chile-primera", "Q606832", "Chile"),
    ("uruguay-primera", "Q287453", "Uruguay"),
    ("saudi-pro-league", "Q255633", "Saudi Arabia"),
    ("j1-league", "Q276445", "Japan"),
    ("k-league-1", "Q2386334", "South Korea"),
    ("isl", "Q16056350", "India"),
    ("a-league", "Q219586", "Australia / NZ"),
    ("chinese-super-league", "Q209318", "China"),
    ("qatar-stars-league", "Q60681", "Qatar"),
    ("egyptian-pl", "Q680619", "Egypt"),
    ("sa-premiership", "Q16056559", "South Africa"),
    ("botola-pro", "Q570246", "Morocco"),
]

# Explicit Wikipedia titles for our existing non-Luukhopman clubs so all 50 baseline clubs get real Wikipedia crests too
EXISTING_WIKI_TITLES = {
    "inter-miami": ("Inter Miami CF", "mls", "USA"),
    "la-galaxy": ("LA Galaxy", "mls", "USA"),
    "club-america": ("Club América", "liga-mx", "Mexico"),
    "al-nassr": ("Al-Nassr FC", "saudi-pro-league", "Saudi Arabia"),
    "al-hilal": ("Al-Hilal SFC", "saudi-pro-league", "Saudi Arabia"),
    "flamengo": ("CR Flamengo", "brasileirao", "Brazil"),
    "palmeiras": ("Sociedade Esportiva Palmeiras", "brasileirao", "Brazil"),
    "santos-fc": ("Santos FC", "brasileirao", "Brazil"),
    "boca-juniors": ("Boca Juniors", "argentina-primera", "Argentina"),
    "river-plate": ("Club Atlético River Plate", "argentina-primera", "Argentina"),
    "al-ahly": ("Al Ahly SC", "egyptian-pl", "Egypt"),
    "mohun-bagan": ("Mohun Bagan Super Giant", "isl", "India"),
    "east-bengal": ("East Bengal FC", "isl", "India"),
    "bengaluru-fc": ("Bengaluru FC", "isl", "India"),
    "vissel-kobe": ("Vissel Kobe", "j1-league", "Japan"),
    "urawa-reds": ("Urawa Red Diamonds", "j1-league", "Japan"),
}

BAD_IMG_TERMS = (
    "stadium", "arena", "estadio", "park", "field", "pitch", "ground",
    "jersey", "kit_", "shirt", "squad", "player", "supporters", "ultras",
    "flag_of", "map_", "location", "celebrat", "trophy", "cup_", "manager",
    "match", "derby", "ball", "boots"
)

def is_likely_crest(page_image_name: str, thumb_url: str) -> bool:
    if not page_image_name or not thumb_url:
        return False
    low = page_image_name.lower()
    if any(bad in low for bad in BAD_IMG_TERMS):
        return False
    if low.endswith(".svg") or low.endswith(".png"):
        return True
    if any(good in low for good in ("logo", "crest", "badge", "escudo", "wappen", "emblem", "seal", "shield")):
        return True
    return False

def batch_fetch_wiki_crests(wiki_titles: list[str]) -> dict[str, tuple[str, str]]:
    """Return wiki_title -> (thumb_url, attribution_text)."""
    out = {}
    unique = list(dict.fromkeys(wiki_titles))
    for i in range(0, len(unique), 40):
        batch = unique[i:i+40]
        u = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode({
            "action": "query",
            "format": "json",
            "redirects": "1",
            "prop": "pageimages",
            "pithumbsize": "320",
            "pilicense": "any",
            "titles": "|".join(batch),
        })
        try:
            d = fetch_json(u, timeout=25)
        except Exception as e:
            print("Wiki pageimages batch err:", e)
            continue
        redirects = {x["from"]: x["to"] for x in d.get("query", {}).get("redirects", [])}
        norm = {x["from"]: x["to"] for x in d.get("query", {}).get("normalized", [])}
        by_title = {p["title"]: p for p in d.get("query", {}).get("pages", {}).values() if "title" in p}
        for orig in batch:
            t1 = norm.get(orig, orig)
            t2 = redirects.get(t1, t1)
            page = by_title.get(t2)
            if not page:
                continue
            thumb = (page.get("thumbnail") or {}).get("source")
            pimg = page.get("pageimage") or ""
            if thumb and is_likely_crest(pimg, thumb):
                source_kind = "Wikimedia Commons Crest" if "/commons/" in thumb else "Wikipedia Club Crest (Reference)"
                out[orig] = (thumb, source_kind)
        time.sleep(0.1)
    return out

def check_image_head(url: str) -> bool:
    try:
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=10) as r:
            ctype = (r.headers.get("Content-Type") or "").lower()
            return r.status == 200 and "image" in ctype
    except Exception:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Range": "bytes=0-64"})
            with urllib.request.urlopen(req, timeout=10) as r:
                ctype = (r.headers.get("Content-Type") or "").lower()
                return r.status in (200, 206) and "image" in ctype
        except Exception:
            return False

def main():
    env = load_env(ENV_PATH)
    supa_url = env["NEXT_PUBLIC_SUPABASE_URL"]
    supa_key = env["SUPABASE_SERVICE_ROLE_KEY"]

    # Load existing clubs from Supabase to preserve foreign keys and colors
    req = urllib.request.Request(
        f"{supa_url}/rest/v1/clubs?select=*",
        headers={"apikey": supa_key, "Authorization": f"Bearer {supa_key}"},
    )
    existing_clubs = json.loads(urllib.request.urlopen(req, timeout=20).read().decode("utf-8"))
    existing_by_id = {c["id"]: c for c in existing_clubs}
    print(f"Loaded {len(existing_clubs)} existing clubs from Supabase.")

    # Step 1: Upsert all 49 World Leagues / Divisions
    print(f"Upserting {len(WORLD_LEAGUES)} world leagues/divisions...")
    supabase_upsert(supa_url, supa_key, "leagues", WORLD_LEAGUES)

    clubs_by_id: dict[str, dict] = {}
    used_norm_names: set[str] = set()

    # Step 2: Pull 396 clubs across 25 Top European Leagues from luukhopman/football-logos
    tree = fetch_json("https://api.github.com/repos/luukhopman/football-logos/git/trees/master?recursive=1", timeout=25)
    blobs = [x["path"] for x in tree.get("tree", []) if x["type"] == "blob" and x["path"].startswith("logos/")]
    print(f"Fetched {len(blobs)} crest files from luukhopman/football-logos.")

    for idx, blob_path in enumerate(blobs):
        parts = blob_path.split("/", 2)
        if len(parts) != 3:
            continue
        folder, filename = parts[1], parts[2]
        if folder not in LUUKHOPMAN_LEAGUE_MAP or not filename.lower().endswith(".png"):
            continue
        league_id, country = LUUKHOPMAN_LEAGUE_MAP[folder]
        club_name = filename[:-4].strip()
        alias_k = clean_alias_key(club_name)
        cid = EXISTING_CLUB_ALIASES.get(alias_k) or slugify(f"{club_name}-{league_id[:4]}")
        if EXISTING_CLUB_ALIASES.get(alias_k):
            cid = EXISTING_CLUB_ALIASES[alias_k]
        else:
            # Prefer clean short slug when unique
            base_slug = slugify(club_name)
            cid = base_slug if base_slug not in clubs_by_id and base_slug not in existing_by_id else slugify(f"{club_name}-{country[:3]}")

        old = existing_by_id.get(cid, {})
        pal = PALETTES[idx % len(PALETTES)]
        cdn_url = "https://cdn.jsdelivr.net/gh/luukhopman/football-logos@master/" + urllib.parse.quote(blob_path)

        # Keep clean display name if existing curated club, else filename
        display_name = old.get("name") or club_name
        short_name = old.get("short_name") or make_short_code(display_name)
        clubs_by_id[cid] = {
            "id": cid,
            "name": display_name,
            "short_name": short_name,
            "league_id": league_id,  # Notably moves ajax -> eredivisie, benfica -> primeira-liga!
            "country": old.get("country") or country,
            "founded_year": old.get("founded_year"),
            "stadium": old.get("stadium"),
            "primary_color": old.get("primary_color") or pal[0],
            "secondary_color": old.get("secondary_color") or pal[1],
            "accent_color": old.get("accent_color") or pal[2],
            "badge_code": short_name,
            "tactical_identity": old.get("tactical_identity") or f"{folder.split(' - ')[-1]} Club Identity",
            "logo_url": cdn_url,
            "logo_license": "luukhopman/football-logos CDN",
            "logo_attribution": "jsDelivr / luukhopman/football-logos",
            "is_official_crest": True,
        }
        used_norm_names.add(alias_k)
        used_norm_names.add(normalize_key(display_name))

    # Ensure legends-fc stays preserved
    if "legends-fc" in existing_by_id and "legends-fc" not in clubs_by_id:
        clubs_by_id["legends-fc"] = existing_by_id["legends-fc"]

    # Step 3: Pull clubs for Tier 2 Europe + Americas + Asia/Oceania + Africa via Wikidata in small fast batches
    q_to_slug = {qid: (slug, country) for slug, qid, country in WIKIDATA_EXTRA_LEAGUES}
    raw_rows = []
    for b_idx in range(0, len(WIKIDATA_EXTRA_LEAGUES), 4):
        chunk = WIKIDATA_EXTRA_LEAGUES[b_idx:b_idx+4]
        vals = " ".join(f"wd:{qid}" for _, qid, _ in chunk)
        sparql = f"""
        SELECT DISTINCT ?league ?club ?clubLabel ?article ?countryLabel ?founded ?stadiumLabel WHERE {{
          VALUES ?league {{ {vals} }}
          ?club wdt:P31/wdt:P279* wd:Q476028 ;
                wdt:P118 ?league .
          ?article schema:about ?club ;
                   schema:isPartOf <https://en.wikipedia.org/> .
          OPTIONAL {{ ?club wdt:P17 ?country . }}
          OPTIONAL {{ ?club wdt:P571 ?founded . }}
          OPTIONAL {{ ?club wdt:P115 ?stadium . }}
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
        }}
        """
        wu = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"format": "json", "query": sparql})
        for attempt in range(2):
            try:
                wdata = fetch_json(wu, timeout=35)
                rows_b = wdata.get("results", {}).get("bindings", [])
                raw_rows.extend(rows_b)
                print(f"  Batch {b_idx//4 + 1}: +{len(rows_b)} clubs")
                break
            except Exception as e:
                print(f"  Batch {b_idx//4 + 1} retry {attempt+1}: {e}")
                time.sleep(1.5)
        time.sleep(0.3)
    print(f"Fetched {len(raw_rows)} Wikidata club rows for extra global divisions.")

    candidates = []
    seen_qids_or_ids = set(clubs_by_id.keys())
    for idx, row in enumerate(raw_rows):
        lq = row["league"]["value"].split("/")[-1]
        if lq not in q_to_slug:
            continue
        league_id, default_country = q_to_slug[lq]
        cname = row["clubLabel"]["value"].strip()
        if cname.startswith("Q") and cname[1:].isdigit():
            continue
        article_url = row["article"]["value"]
        wiki_title = urllib.parse.unquote(article_url.split("/wiki/")[-1]).replace("_", " ")
        alias_k = clean_alias_key(cname)
        norm_k = normalize_key(cname)

        # Skip if already added in Tier 1 European division!
        mapped_cid = EXISTING_CLUB_ALIASES.get(alias_k)
        if mapped_cid and mapped_cid in clubs_by_id:
            continue
        if (alias_k in used_norm_names or (norm_k and norm_k in used_norm_names)) and not mapped_cid:
            continue

        cid = mapped_cid or slugify(cname)
        if not cid:
            continue
        if cid in seen_qids_or_ids:
            if not mapped_cid:
                continue

        founded_val = None
        if "founded" in row:
            m = re.match(r"^(\d{4})", row["founded"]["value"])
            if m:
                founded_val = int(m.group(1))
        stadium_val = row.get("stadiumLabel", {}).get("value")
        if stadium_val and stadium_val.startswith("Q") and stadium_val[1:].isdigit():
            stadium_val = None
        country_val = row.get("countryLabel", {}).get("value") or default_country
        if country_val == "United States":
            country_val = "USA"

        candidates.append({
            "cid": cid,
            "name": cname,
            "wiki_title": wiki_title,
            "league_id": league_id,
            "country": country_val,
            "founded_year": founded_val,
            "stadium": stadium_val,
            "pal": PALETTES[idx % len(PALETTES)],
        })
        seen_qids_or_ids.add(cid)
        used_norm_names.add(alias_k)
        if norm_k:
            used_norm_names.add(norm_k)

    # Also ensure our 16 existing non-Luukhopman clubs get resolved cleanly via EXISTING_WIKI_TITLES
    all_wiki_titles = [c["wiki_title"] for c in candidates] + [v[0] for v in EXISTING_WIKI_TITLES.values()]
    print(f"Fetching Wikipedia pageimages crests for {len(all_wiki_titles)} clubs...")
    wiki_crests = batch_fetch_wiki_crests(all_wiki_titles)
    print(f"Wikipedia returned {len(wiki_crests)} crest candidates.")

    for c in candidates:
        cid = c["cid"]
        old = existing_by_id.get(cid, {})
        crest_info = wiki_crests.get(c["wiki_title"])
        display_name = old.get("name") or c["name"]
        short_name = old.get("short_name") or make_short_code(display_name)
        clubs_by_id[cid] = {
            "id": cid,
            "name": display_name,
            "short_name": short_name,
            "league_id": old.get("league_id") or c["league_id"],
            "country": old.get("country") or c["country"],
            "founded_year": old.get("founded_year") or c["founded_year"],
            "stadium": old.get("stadium") or c["stadium"],
            "primary_color": old.get("primary_color") or c["pal"][0],
            "secondary_color": old.get("secondary_color") or c["pal"][1],
            "accent_color": old.get("accent_color") or c["pal"][2],
            "badge_code": short_name,
            "tactical_identity": old.get("tactical_identity") or f"{c['country']} Club Football",
            "logo_url": crest_info[0] if crest_info else old.get("logo_url"),
            "logo_license": crest_info[1] if crest_info else (old.get("logo_license") or "Custom Alternative Identity"),
            "logo_attribution": "Wikipedia / Wikimedia PageImages" if crest_info else (old.get("logo_attribution") or ""),
            "is_official_crest": True if crest_info else bool(old.get("is_official_crest") and old.get("logo_url")),
        }

    # Ensure existing non-Luukhopman clubs got their wiki crest even if Wikidata omitted them
    for cid, (wtitle, lid, ctry) in EXISTING_WIKI_TITLES.items():
        old = existing_by_id.get(cid)
        if not old:
            continue
        cur = clubs_by_id.get(cid, dict(old))
        crest_info = wiki_crests.get(wtitle)
        if crest_info and not cur.get("logo_url"):
            cur["logo_url"] = crest_info[0]
            cur["logo_license"] = crest_info[1]
            cur["logo_attribution"] = "Wikipedia / Wikimedia PageImages"
            cur["is_official_crest"] = True
        elif cur.get("logo_url"):
            cur["is_official_crest"] = True
        clubs_by_id[cid] = cur

    # Step 4: Live HTTP verification of EVERY non-null logo_url concurrently!
    all_clubs = list(clubs_by_id.values())
    urls_to_check = [(c["id"], c["logo_url"]) for c in all_clubs if c.get("logo_url")]
    print(f"Verifying HTTP 200 image/* across {len(urls_to_check)} club crest URLs...")
    broken_ids = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=24) as pool:
        futs = {pool.submit(check_image_head, url): cid for cid, url in urls_to_check}
        for fut in concurrent.futures.as_completed(futs):
            cid = futs[fut]
            ok = fut.result()
            if not ok:
                broken_ids.append(cid)

    for cid in broken_ids:
        clubs_by_id[cid]["logo_url"] = None
        clubs_by_id[cid]["is_official_crest"] = False
        clubs_by_id[cid]["logo_license"] = "Custom Alternative Identity"
        clubs_by_id[cid]["logo_attribution"] = ""

    final_clubs = list(clubs_by_id.values())
    official_total = sum(1 for c in final_clubs if c.get("is_official_crest") and c.get("logo_url"))
    fallback_total = len(final_clubs) - official_total
    print(f"Verified! Total clubs: {len(final_clubs)} | Real verified crests: {official_total} | Fallback vector: {fallback_total} | Broken stripped: {len(broken_ids)}")

    # Upsert clubs in batches of 100
    for i in range(0, len(final_clubs), 100):
        supabase_upsert(supa_url, supa_key, "clubs", final_clubs[i:i+100])

    # Count clubs per league for report
    per_league = {}
    for c in final_clubs:
        per_league[c["league_id"]] = per_league.get(c["league_id"], 0) + 1

    report = {
        "leagues_total": len(WORLD_LEAGUES),
        "clubs_total": len(final_clubs),
        "official_crests_verified": official_total,
        "fallback_identities": fallback_total,
        "broken_crests_stripped": len(broken_ids),
        "clubs_per_league": dict(sorted(per_league.items(), key=lambda x: -x[1])),
    }
    REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("Wrote report:", REPORT_PATH)
    print(json.dumps(report, indent=2))

if __name__ == "__main__":
    main()
