import concurrent.futures
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

from fetch_and_seed import load_env, supabase_upsert

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = BASE_DIR / ".env.local"
REPORT_PATH = BASE_DIR / "scripts" / "world_clubs_report.json"

HDR = {"User-Agent": "FootballUniverse2/2.0 (https://github.com/rahul2009438-cyber/football-universe)"}

BAD_TERMS = (
    "stadium", "arena", "estadio", "park", "field", "pitch", "ground",
    "jersey", "kit_", "shirt", "squad", "player", "supporters", "ultras",
    "flag_of", "map_", "location", "celebrat", "trophy", "cup_", "manager",
    "match", "derby", "ball", "boots", "commons-logo", "wikidata", "edit-icon",
    "ambox", "question_book", "portal-puzzle", "symbol_", "red_pog", "blue_pog",
    "soccerball_current", "crystal_clear", "oojs_", "nuvola_"
)
GOOD_CREST_TERMS = ("logo", "crest", "badge", "escudo", "wappen", "emblem", "seal", "shield", "simbolo", "stemma")

def fetch_json(url: str, timeout=25):
    req = urllib.request.Request(url, headers=HDR)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))

def is_good_crest_name(fname: str) -> bool:
    low = fname.lower()
    if any(b in low for b in BAD_TERMS):
        return False
    if low.endswith(".svg") or low.endswith(".png"):
        return any(g in low for g in GOOD_CREST_TERMS) or (
            ("fc" in low or "sc" in low or "cf" in low or "ac" in low or "club" in low) and "flag" not in low
        )
    return False

def check_url_polite(url: str) -> bool:
    for attempt in range(2):
        try:
            req = urllib.request.Request(url, method="GET", headers={**HDR, "Range": "bytes=0-128"})
            with urllib.request.urlopen(req, timeout=12) as r:
                ctype = (r.headers.get("Content-Type") or "").lower()
                return r.status in (200, 206) and "image" in ctype
        except Exception as e:
            if "429" in str(e):
                time.sleep(1.5)
                continue
            return False
    return False

MANUAL_WIKI_TITLES = {
    "mohun-bagan": "Mohun Bagan Super Giant",
    "east-bengal": "East Bengal FC",
    "bengaluru-fc": "Bengaluru FC",
    "al-ahly": "Al Ahly SC",
    "urawa-reds": "Urawa Red Diamonds",
    "los-angeles-fc": "Los Angeles FC",
    "fluminense-f-c": "Fluminense FC",
    "fluminense-fc": "Fluminense FC",
    "derby-county-f-c": "Derby County F.C.",
    "sheffield-united-f-c": "Sheffield United F.C.",
    "queens-park-rangers-f-c": "Queens Park Rangers F.C.",
}

def main():
    env = load_env(ENV_PATH)
    supa_url = env["NEXT_PUBLIC_SUPABASE_URL"]
    supa_key = env["SUPABASE_SERVICE_ROLE_KEY"]

    # Fetch all clubs (paginated)
    all_clubs = []
    for offset in range(0, 3000, 1000):
        req = urllib.request.Request(
            f"{supa_url}/rest/v1/clubs?select=*&order=id&offset={offset}&limit=1000",
            headers={"apikey": supa_key, "Authorization": f"Bearer {supa_key}"},
        )
        batch = json.loads(urllib.request.urlopen(req, timeout=20).read().decode("utf-8"))
        all_clubs.extend(batch)
        if len(batch) < 1000:
            break

    fallbacks = [c for c in all_clubs if not c.get("is_official_crest") and c["id"] != "legends-fc"]
    print(f"Total clubs: {len(all_clubs)}, recovering crests for {len(fallbacks)} fallback clubs...")

    # Clean titles to query on enwiki
    title_for_cid = {}
    for c in fallbacks:
        title = MANUAL_WIKI_TITLES.get(c["id"], c["name"])
        title_for_cid[c["id"]] = title

    # Step A: Search Wikipedia pageimages first, then inspect File:... candidates from prop=images for misses
    unique_titles = list(dict.fromkeys(title_for_cid.values()))
    title_to_thumb = {}
    title_to_imgfiles = {}

    for i in range(0, len(unique_titles), 30):
        batch = unique_titles[i:i+30]
        u = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode({
            "action": "query",
            "format": "json",
            "redirects": "1",
            "prop": "pageimages|images",
            "pithumbsize": "320",
            "pilicense": "any",
            "imlimit": "20",
            "titles": "|".join(batch),
        })
        try:
            d = fetch_json(u, timeout=25)
        except Exception as e:
            print("Batch error:", e)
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
            if thumb and not any(b in pimg.lower() for b in BAD_TERMS) and (pimg.lower().endswith(".svg") or pimg.lower().endswith(".png") or any(g in pimg.lower() for g in GOOD_CREST_TERMS)):
                title_to_thumb[orig] = (thumb, "Wikimedia Commons Crest" if "/commons/" in thumb else "Wikipedia Club Crest (Reference)")
            else:
                # Inspect images on the club page for a genuine logo/crest file
                imgs = [im["title"] for im in (page.get("images") or []) if is_good_crest_name(im["title"])]
                if imgs:
                    title_to_imgfiles[orig] = imgs[0]
        time.sleep(0.12)

    # Resolve File:... imageinfo thumb URLs for title_to_imgfiles
    if title_to_imgfiles:
        fnames = list(dict.fromkeys(title_to_imgfiles.values()))
        file_to_url = {}
        for i in range(0, len(fnames), 25):
            batch = fnames[i:i+25]
            u = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode({
                "action": "query",
                "format": "json",
                "prop": "imageinfo",
                "iiprop": "url",
                "iiurlwidth": "320",
                "titles": "|".join(batch),
            })
            try:
                d = fetch_json(u, timeout=20)
                for p in d.get("query", {}).get("pages", {}).values():
                    ii = (p.get("imageinfo") or [{}])[0]
                    url = ii.get("thumburl") or ii.get("url")
                    if url and p.get("title"):
                        file_to_url[p["title"]] = url
            except Exception:
                pass
            time.sleep(0.1)

        for orig, fname in title_to_imgfiles.items():
            if fname in file_to_url:
                u = file_to_url[fname]
                title_to_thumb[orig] = (u, "Wikimedia Commons Crest" if "/commons/" in u else "Wikipedia Club Crest (Reference)")

    print(f"Found {len(title_to_thumb)} crest URLs for previously fallback clubs. Verifying politely (4 workers)...")

    verified_updates = []
    candidates = []
    for c in fallbacks:
        t = title_for_cid[c["id"]]
        if t in title_to_thumb:
            candidates.append((c, title_to_thumb[t][0], title_to_thumb[t][1]))

    def verify_one(item):
        c, url, lic = item
        time.sleep(0.05)
        ok = check_url_polite(url)
        return (c, url, lic, ok)

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for c, url, lic, ok in pool.map(verify_one, candidates):
            if ok:
                upd = dict(c)
                upd["logo_url"] = url
                upd["logo_license"] = lic
                upd["logo_attribution"] = "Wikipedia / Wikimedia PageImages"
                upd["is_official_crest"] = True
                verified_updates.append(upd)

    print(f"Recovered {len(verified_updates)} verified club crests!")
    for i in range(0, len(verified_updates), 100):
        supabase_upsert(supa_url, supa_key, "clubs", verified_updates[i:i+100])

    # Refresh counts from Supabase
    refetched = []
    for offset in range(0, 3000, 1000):
        req = urllib.request.Request(
            f"{supa_url}/rest/v1/clubs?select=id,league_id,is_official_crest,logo_url&order=id&offset={offset}&limit=1000",
            headers={"apikey": supa_key, "Authorization": f"Bearer {supa_key}"},
        )
        batch = json.loads(urllib.request.urlopen(req, timeout=20).read().decode("utf-8"))
        refetched.extend(batch)
        if len(batch) < 1000:
            break

    l_req = urllib.request.Request(
        f"{supa_url}/rest/v1/leagues?select=id",
        headers={"apikey": supa_key, "Authorization": f"Bearer {supa_key}"},
    )
    l_rows = json.loads(urllib.request.urlopen(l_req, timeout=20).read().decode("utf-8"))

    official_now = sum(1 for r in refetched if r.get("is_official_crest") and r.get("logo_url"))
    per_lg = {}
    for r in refetched:
        per_lg[r["league_id"]] = per_lg.get(r["league_id"], 0) + 1

    rep = {
        "leagues_total": len(l_rows),
        "clubs_total": len(refetched),
        "official_crests_verified": official_now,
        "fallback_identities": len(refetched) - official_now,
        "clubs_per_league": dict(sorted(per_lg.items(), key=lambda x: -x[1])),
    }
    REPORT_PATH.write_text(json.dumps(rep, indent=2), encoding="utf-8")
    print("FINAL REPORT:", json.dumps({"leagues_total": rep["leagues_total"], "clubs_total": rep["clubs_total"], "official_crests_verified": rep["official_crests_verified"], "fallback_identities": rep["fallback_identities"]}))

if __name__ == "__main__":
    main()
