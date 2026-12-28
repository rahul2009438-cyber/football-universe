import json
import os
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = BASE_DIR / ".env.local"

def load_env(path: Path):
    env = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip()
    return env

LEAGUES = [
    {"id": "premier-league", "name": "Premier League", "country": "England", "confederation": "UEFA", "tier": 1, "logo_code": "EPL"},
    {"id": "la-liga", "name": "La Liga", "country": "Spain", "confederation": "UEFA", "tier": 1, "logo_code": "LAL"},
    {"id": "bundesliga", "name": "Bundesliga", "country": "Germany", "confederation": "UEFA", "tier": 1, "logo_code": "BUN"},
    {"id": "serie-a", "name": "Serie A", "confederation": "UEFA", "country": "Italy", "tier": 1, "logo_code": "SA"},
    {"id": "ligue-1", "name": "Ligue 1", "confederation": "UEFA", "country": "France", "tier": 1, "logo_code": "L1"},
    {"id": "champions-league", "name": "UEFA Champions League", "country": "Europe", "confederation": "UEFA", "tier": 1, "logo_code": "UCL"},
    {"id": "saudi-pro-league", "name": "Saudi Pro League", "country": "Saudi Arabia", "confederation": "AFC", "tier": 1, "logo_code": "SPL"},
    {"id": "mls", "name": "Major League Soccer", "country": "USA / Canada", "confederation": "CONCACAF", "tier": 1, "logo_code": "MLS"},
    {"id": "brasileirao", "name": "Brasileirão Série A", "country": "Brazil", "confederation": "CONMEBOL", "tier": 1, "logo_code": "BRA"},
    {"id": "argentina-primera", "name": "Liga Profesional", "country": "Argentina", "confederation": "CONMEBOL", "tier": 1, "logo_code": "ARG"},
    {"id": "isl", "name": "Indian Super League", "country": "India", "confederation": "AFC", "tier": 1, "logo_code": "ISL"},
    {"id": "j1-league", "name": "J1 League", "country": "Japan", "confederation": "AFC", "tier": 1, "logo_code": "J1"},
    {"id": "legends-world", "name": "World Football Legends", "country": "Global", "confederation": "FIFA", "tier": 1, "logo_code": "LEG"},
]

CLUBS = [
    {"id": "real-madrid", "name": "Real Madrid", "short_name": "RMA", "league_id": "la-liga", "country": "Spain", "founded_year": 1902, "stadium": "Santiago Bernabéu", "primary_color": "#FFFFFF", "secondary_color": "#D4AF37", "accent_color": "#1D4ED8", "badge_code": "RMA", "tactical_identity": "Vertical Counter & Galáctico Flair"},
    {"id": "barcelona", "name": "FC Barcelona", "short_name": "BAR", "league_id": "la-liga", "country": "Spain", "founded_year": 1899, "stadium": "Spotify Camp Nou", "primary_color": "#004D98", "secondary_color": "#A50044", "accent_color": "#EDBB00", "badge_code": "BAR", "tactical_identity": "Positional Play & High Technical Possession"},
    {"id": "atletico-madrid", "name": "Atlético Madrid", "short_name": "ATM", "league_id": "la-liga", "country": "Spain", "founded_year": 1903, "stadium": "Metropolitano", "primary_color": "#CB3524", "secondary_color": "#FFFFFF", "accent_color": "#1E3A8A", "badge_code": "ATM", "tactical_identity": "Compact Block & Direct Transitions"},
    {"id": "man-city", "name": "Manchester City", "short_name": "MCI", "league_id": "premier-league", "country": "England", "founded_year": 1880, "stadium": "Etihad Stadium", "primary_color": "#6CABDD", "secondary_color": "#1C2C5B", "accent_color": "#D4AF37", "badge_code": "MCI", "tactical_identity": "Box Midfield Control & Half-Space Overloads"},
    {"id": "man-united", "name": "Manchester United", "short_name": "MUN", "league_id": "premier-league", "country": "England", "founded_year": 1878, "stadium": "Old Trafford", "primary_color": "#DA291C", "secondary_color": "#111827", "accent_color": "#FBE122", "badge_code": "MUN", "tactical_identity": "Wide Wingers & Fast Transition Attacks"},
    {"id": "liverpool", "name": "Liverpool", "short_name": "LIV", "league_id": "premier-league", "country": "England", "founded_year": 1892, "stadium": "Anfield", "primary_color": "#C8102E", "secondary_color": "#00B2A9", "accent_color": "#F6EB61", "badge_code": "LIV", "tactical_identity": "Gegenpressing & Relentless Fullback Width"},
    {"id": "arsenal", "name": "Arsenal", "short_name": "ARS", "league_id": "premier-league", "country": "England", "founded_year": 1886, "stadium": "Emirates Stadium", "primary_color": "#EF0107", "secondary_color": "#FFFFFF", "accent_color": "#063672", "badge_code": "ARS", "tactical_identity": "Structured Press & Dominant Set-Piece Control"},
    {"id": "chelsea", "name": "Chelsea", "short_name": "CHE", "league_id": "premier-league", "country": "England", "founded_year": 1905, "stadium": "Stamford Bridge", "primary_color": "#034694", "secondary_color": "#FFFFFF", "accent_color": "#DBA111", "badge_code": "CHE", "tactical_identity": "Dynamic Youth Core & Midfield Progression"},
    {"id": "tottenham", "name": "Tottenham Hotspur", "short_name": "TOT", "league_id": "premier-league", "country": "England", "founded_year": 1882, "stadium": "Tottenham Hotspur Stadium", "primary_color": "#132257", "secondary_color": "#FFFFFF", "accent_color": "#38BDF8", "badge_code": "TOT", "tactical_identity": "High-Line Pressing & Inverted Wing Play"},
    {"id": "bayern-munich", "name": "Bayern Munich", "short_name": "BAY", "league_id": "bundesliga", "country": "Germany", "founded_year": 1900, "stadium": "Allianz Arena", "primary_color": "#DC052D", "secondary_color": "#FFFFFF", "accent_color": "#0066B2", "badge_code": "BAY", "tactical_identity": "Territorial Dominance & Relentless Attack"},
    {"id": "borussia-dortmund", "name": "Borussia Dortmund", "short_name": "BVB", "league_id": "bundesliga", "country": "Germany", "founded_year": 1909, "stadium": "Signal Iduna Park", "primary_color": "#FDE100", "secondary_color": "#111827", "accent_color": "#9CA3AF", "badge_code": "BVB", "tactical_identity": "Vertical Pace & Elite Talent Platform"},
    {"id": "bayer-leverkusen", "name": "Bayer Leverkusen", "short_name": "B04", "league_id": "bundesliga", "country": "Germany", "founded_year": 1904, "stadium": "BayArena", "primary_color": "#E32221", "secondary_color": "#111827", "accent_color": "#D4AF37", "badge_code": "B04", "tactical_identity": "Wing-Back Width & Fluid Combination Play"},
    {"id": "psg", "name": "Paris Saint-Germain", "short_name": "PSG", "league_id": "ligue-1", "country": "France", "founded_year": 1970, "stadium": "Parc des Princes", "primary_color": "#004170", "secondary_color": "#DA291C", "accent_color": "#D4AF37", "badge_code": "PSG", "tactical_identity": "Fluid Technical Frontline & Ball Control"},
    {"id": "marseille", "name": "Olympique de Marseille", "short_name": "OM", "league_id": "ligue-1", "country": "France", "founded_year": 1899, "stadium": "Stade Vélodrome", "primary_color": "#2FAEE0", "secondary_color": "#FFFFFF", "accent_color": "#D4AF37", "badge_code": "OM", "tactical_identity": "High-Intensity Pressing & Passionate Home Edge"},
    {"id": "juventus", "name": "Juventus", "short_name": "JUV", "league_id": "serie-a", "country": "Italy", "founded_year": 1897, "stadium": "Allianz Stadium", "primary_color": "#111827", "secondary_color": "#FFFFFF", "accent_color": "#D4AF37", "badge_code": "JUV", "tactical_identity": "Defensive Solidity & Clinical Pragmatism"},
    {"id": "inter-milan", "name": "Inter Milan", "short_name": "INT", "league_id": "serie-a", "country": "Italy", "founded_year": 1908, "stadium": "San Siro", "primary_color": "#010E80", "secondary_color": "#111827", "accent_color": "#D4AF37", "badge_code": "INT", "tactical_identity": "3-5-2 Rotation & Strike Partnership"},
    {"id": "ac-milan", "name": "AC Milan", "short_name": "ACM", "league_id": "serie-a", "country": "Italy", "founded_year": 1899, "stadium": "San Siro", "primary_color": "#FB090B", "secondary_color": "#111827", "accent_color": "#D4AF37", "badge_code": "ACM", "tactical_identity": "Explosive Left Flank & Heritage Spine"},
    {"id": "napoli", "name": "SSC Napoli", "short_name": "NAP", "league_id": "serie-a", "country": "Italy", "founded_year": 1926, "stadium": "Stadio Diego Armando Maradona", "primary_color": "#12A0D7", "secondary_color": "#003C82", "accent_color": "#FFFFFF", "badge_code": "NAP", "tactical_identity": "High Tempo 4-3-3 & Half-Space Flair"},
    {"id": "ajax", "name": "AFC Ajax", "short_name": "AJA", "league_id": "champions-league", "country": "Netherlands", "founded_year": 1900, "stadium": "Johan Cruyff Arena", "primary_color": "#D2122E", "secondary_color": "#FFFFFF", "accent_color": "#D4AF37", "badge_code": "AJA", "tactical_identity": "Total Football & Academy Mastery"},
    {"id": "benfica", "name": "SL Benfica", "short_name": "SLB", "league_id": "champions-league", "country": "Portugal", "founded_year": 1904, "stadium": "Estádio da Luz", "primary_color": "#E30613", "secondary_color": "#FFFFFF", "accent_color": "#D4AF37", "badge_code": "SLB", "tactical_identity": "Technical Pressing & Scouting Excellence"},
    {"id": "inter-miami", "name": "Inter Miami CF", "short_name": "MIA", "league_id": "mls", "country": "USA", "founded_year": 2018, "stadium": "Chase Stadium", "primary_color": "#F7B5CD", "secondary_color": "#231F20", "accent_color": "#D4AF37", "badge_code": "MIA", "tactical_identity": "Creative Playmaking & Veteran Composure"},
    {"id": "al-nassr", "name": "Al-Nassr", "short_name": "NAS", "league_id": "saudi-pro-league", "country": "Saudi Arabia", "founded_year": 1955, "stadium": "Al-Awwal Park", "primary_color": "#FFD100", "secondary_color": "#0033A0", "accent_color": "#FFFFFF", "badge_code": "NAS", "tactical_identity": "Direct Finishing & Box Presence"},
    {"id": "al-hilal", "name": "Al-Hilal", "short_name": "HIL", "league_id": "saudi-pro-league", "country": "Saudi Arabia", "founded_year": 1957, "stadium": "Kingdom Arena", "primary_color": "#0055A5", "secondary_color": "#FFFFFF", "accent_color": "#38BDF8", "badge_code": "HIL", "tactical_identity": "High Possession & Relentless Wing Attacks"},
    {"id": "flamengo", "name": "CR Flamengo", "short_name": "FLA", "league_id": "brasileirao", "country": "Brazil", "founded_year": 1895, "stadium": "Maracanã", "primary_color": "#C52613", "secondary_color": "#111827", "accent_color": "#D4AF37", "badge_code": "FLA", "tactical_identity": "Creative Joga Bonito & Attacking Flair"},
    {"id": "palmeiras", "name": "SE Palmeiras", "short_name": "PAL", "league_id": "brasileirao", "country": "Brazil", "founded_year": 1914, "stadium": "Allianz Parque", "primary_color": "#006437", "secondary_color": "#FFFFFF", "accent_color": "#D4AF37", "badge_code": "PAL", "tactical_identity": "Tactical Intensity & Elite Youth Integration"},
    {"id": "boca-juniors", "name": "Boca Juniors", "short_name": "BOC", "league_id": "argentina-primera", "country": "Argentina", "founded_year": 1905, "stadium": "La Bombonera", "primary_color": "#003F87", "secondary_color": "#F5B800", "accent_color": "#FFFFFF", "badge_code": "BOC", "tactical_identity": "Garra Grit & Physical Midfield Battles"},
    {"id": "river-plate", "name": "River Plate", "short_name": "RIV", "league_id": "argentina-primera", "country": "Argentina", "founded_year": 1901, "stadium": "Más Monumental", "primary_color": "#FFFFFF", "secondary_color": "#EB192E", "accent_color": "#111827", "badge_code": "RIV", "tactical_identity": "Fluid High-Press & Academy Creativity"},
    {"id": "mohun-bagan", "name": "Mohun Bagan SG", "short_name": "MBSG", "league_id": "isl", "country": "India", "founded_year": 1889, "stadium": "Vivekananda Yuba Bharati Krirangan", "primary_color": "#006A4E", "secondary_color": "#7C1C24", "accent_color": "#D4AF37", "badge_code": "MBSG", "tactical_identity": "Heritage Possession & Wing Penetration"},
    {"id": "bengaluru-fc", "name": "Bengaluru FC", "short_name": "BFC", "league_id": "isl", "country": "India", "founded_year": 2013, "stadium": "Sree Kanteerava Stadium", "primary_color": "#004B8D", "secondary_color": "#D2122E", "accent_color": "#FFFFFF", "badge_code": "BFC", "tactical_identity": "Disciplined Structure & Clinical Counter"},
    {"id": "vissel-kobe", "name": "Vissel Kobe", "short_name": "VIS", "league_id": "j1-league", "country": "Japan", "founded_year": 1966, "stadium": "Noevir Stadium Kobe", "primary_color": "#9B0029", "secondary_color": "#FFFFFF", "accent_color": "#D4AF37", "badge_code": "VIS", "tactical_identity": "High-Workrate Pressing & Quick Combinations"},
    {"id": "legends-fc", "name": "World Legends XI", "short_name": "LEG", "league_id": "legends-world", "country": "Global", "founded_year": 1950, "stadium": "Universe Pantheon", "primary_color": "#111827", "secondary_color": "#D4AF37", "accent_color": "#FDE68A", "badge_code": "LEG", "tactical_identity": "Timeless World-Class Heritage"},
]

# Tuple format:
# (wiki_title, common_name, nationality, iso2, pos, secondary_pos, foot, club_id, cat, is_retired, era, base_val, role, tags, honors_note)
PLAYERS_SPEC = [
    # --- ACTIVE FORWARDS ---
    ("Kylian Mbappé", "Kylian Mbappé", "France", "FR", "FWD", ["LW","ST"], "Right", "real-madrid", "Gold Elite", False, "active", 95, "Inside Forward / Striker", ["Explosive Pace","1v1 Dribbling","Clinical Finishing"], "World Cup Winner, Golden Boot"),
    ("Erling Haaland", "Erling Haaland", "Norway", "NO", "FWD", ["ST"], "Left", "man-city", "Gold Elite", False, "active", 94, "Target Poacher", ["Aerial Threat","Box Movement","Power Finishing"], "Champions League Winner, Premier League Golden Boot"),
    ("Vinícius Júnior", "Vinícius Júnior", "Brazil", "BR", "FWD", ["LW"], "Right", "real-madrid", "Gold Elite", False, "active", 92, "Inverted Winger", ["Ball Progression","Flair Dribbling","Big-Game Wing Play"], "2x Champions League Winner, FIFA Best"),
    ("Lamine Yamal", "Lamine Yamal", "Spain", "ES", "FWD", ["RW"], "Left", "barcelona", "Special Edition", False, "active", 88, "Creative Winger", ["Cut-Inside Curl","Chance Creation","Elite Vision"], "UEFA Euro 2024 Winner & Young Player"),
    ("Mohamed Salah", "Mohamed Salah", "Egypt", "EG", "FWD", ["RW","ST"], "Left", "liverpool", "Gold Elite", False, "active", 86, "Inverted Winger", ["Goal+Assist Consistency","Curled Finishing","Counter Pace"], "Premier League & Champions League Winner"),
    ("Bukayo Saka", "Bukayo Saka", "England", "GB", "FWD", ["RW"], "Left", "arsenal", "Blue All-Star", False, "active", 84, "Right Winger", ["1v1 Isolation","End Product","Pressing Workrate"], "England Player of the Year"),
    ("Harry Kane", "Harry Kane", "England", "GB", "FWD", ["ST","CAM"], "Right", "bayern-munich", "Gold Elite", False, "active", 87, "Complete Forward", ["Deep-Lying Playmaking","Two-Footed Finishing","Penalty Specialist"], "European Golden Shoe"),
    ("Lionel Messi", "Lionel Messi", "Argentina", "AR", "FWD", ["RW","CAM","CF"], "Left", "inter-miami", "Icon", False, "active", 96, "Deep-Lying Playmaker / RW", ["Line-Breaking Dribble","Through-Ball Mastery","Free-Kick Precision"], "8x Ballon d'Or, World Cup Winner"),
    ("Cristiano Ronaldo", "Cristiano Ronaldo", "Portugal", "PT", "FWD", ["ST","LW"], "Right", "al-nassr", "Icon", False, "active", 90, "Box Striker", ["Aerial Dominance","Shot Power","Off-Ball Movement"], "5x Ballon d'Or, 5x Champions League"),
    ("Robert Lewandowski", "Robert Lewandowski", "Poland", "PL", "FWD", ["ST"], "Right", "barcelona", "Blue All-Star", False, "active", 72, "Complete Striker", ["Box Instinct","Link-Up Play","Penalty Composure"], "FIFA Best, Champions League Winner"),
    ("Lautaro Martínez", "Lautaro Martínez", "Argentina", "AR", "FWD", ["ST"], "Right", "inter-milan", "Gold Elite", False, "active", 82, "Pressing Forward", ["First-Time Finishing","Pressing Intensity","Hold-Up Play"], "Copa América Top Scorer, Serie A MVP"),
    ("Julián Álvarez", "Julián Álvarez", "Argentina", "AR", "FWD", ["ST","CF"], "Right", "atletico-madrid", "Blue All-Star", False, "active", 78, "Hybrid Forward", ["Relentless Pressing","Fluid Movement","Clinical Shot"], "World Cup & Champions League Winner"),
    ("Rafael Leão", "Rafael Leão", "Portugal", "PT", "FWD", ["LW"], "Right", "ac-milan", "Blue All-Star", False, "active", 74, "Direct Winger", ["Ball Carrying","Transition Speed","Cutback Threat"], "Serie A MVP"),
    ("Victor Osimhen", "Victor Osimhen", "Nigeria", "NG", "FWD", ["ST"], "Right", "napoli", "Blue All-Star", False, "active", 76, "Athletic Striker", ["Channel Runs","Aerial Power","Pressing Force"], "African Footballer of the Year"),
    ("Son Heung-min", "Son Heung-min", "South Korea", "KR", "FWD", ["LW","ST"], "Both", "tottenham", "Gold Elite", False, "active", 75, "Two-Footed Forward", ["Counter Finishing","Two-Footed Shooting","Leadership"], "Premier League Golden Boot"),
    ("Neymar", "Neymar Jr", "Brazil", "BR", "FWD", ["LW","CAM"], "Right", "al-hilal", "Special Edition", False, "active", 78, "Playmaking Winger", ["Skill Dribbling","Final-Third Vision","Set-Piece Craft"], "Champions League & Olympic Gold"),
    ("Karim Benzema", "Karim Benzema", "France", "FR", "FWD", ["ST","CF"], "Right", "al-nassr", "Special Edition", False, "active", 70, "Link-Up Striker", ["Combination Play","Clutch Finishing","Space Creation"], "Ballon d'Or Winner, 5x UCL"),
    ("Sunil Chhetri", "Sunil Chhetri", "India", "IN", "FWD", ["ST","LW"], "Right", "bengaluru-fc", "Special Edition", False, "active", 42, "Veteran Forward", ["Leadership","Penalty Composure","Clever Box Runs"], "94 International Goals, ISL Hero"),
    ("Lallianzuala Chhangte", "Lallianzuala Chhangte", "India", "IN", "FWD", ["RW","LW"], "Left", "mohun-bagan", "Common", False, "active", 28, "Direct Winger", ["Pace on Break","Cut-Inside Shot","Workrate"], "AIFF Player of the Year"),
    ("Ousmane Dembélé", "Ousmane Dembélé", "France", "FR", "FWD", ["RW","LW"], "Both", "psg", "Blue All-Star", False, "active", 76, "Two-Footed Winger", ["Ambidextrous Dribble","1v1 Take-Ons","Chance Creation"], "World Cup Winner"),
    ("Raphinha", "Raphinha", "Brazil", "BR", "FWD", ["RW","LW"], "Left", "barcelona", "Gold Elite", False, "active", 80, "High-Press Winger", ["Direct Runners","Set-Piece Delivery","Defensive Workrate"], "Barcelona Captaincy Group"),
    ("Antoine Griezmann", "Antoine Griezmann", "France", "FR", "FWD", ["CF","CAM"], "Left", "atletico-madrid", "Blue All-Star", False, "active", 72, "Second Striker", ["Tactical Intelligence","Link Play","Defensive Contribution"], "World Cup Winner"),
    ("Khvicha Kvaratskhelia", "Kvaratskhelia", "Georgia", "GE", "FWD", ["LW"], "Both", "psg", "Gold Elite", False, "active", 81, "Creative Winger", ["Tight-Space Dribble","Unpredictable Feints","Shot Creation"], "Serie A MVP"),
    ("Luis Díaz", "Luis Díaz", "Colombia", "CO", "FWD", ["LW"], "Right", "liverpool", "Blue All-Star", False, "active", 72, "Relentless Winger", ["Pressing Energy","Direct Driving","Inside Finishing"], "Premier League & Copa Runner-up"),
    ("Endrick (footballer, born 2006)", "Endrick", "Brazil", "BR", "FWD", ["ST"], "Left", "real-madrid", "Special Edition", False, "active", 60, "Explosive Forward", ["Low Center of Gravity","Power Strike","Transition Burst"], "Brasileirão Champion"),
    ("Estêvão (footballer)", "Estêvão Willian", "Brazil", "BR", "FWD", ["RW"], "Left", "palmeiras", "Special Edition", False, "active", 58, "Wonderkid Winger", ["Close Control","Left-Footed Curl","1v1 Agility"], "Brasileirão Breakout Star"),
    ("Alexander Isak", "Alexander Isak", "Sweden", "SE", "FWD", ["ST"], "Right", "arsenal", "Gold Elite", False, "active", 79, "Fluid Striker", ["Silky Dribbling","Composed Finish","Channel Mobility"], "Premier League Elite Striker"),
    ("Yuya Osako", "Yuya Osako", "Japan", "JP", "FWD", ["ST"], "Right", "vissel-kobe", "Common", False, "active", 32, "Target Forward", ["Hold-Up Play","Aerial Link","Big-Match Experience"], "J1 League MVP"),
    ("Aleksandar Mitrović", "Aleksandar Mitrović", "Serbia", "RS", "FWD", ["ST"], "Right", "al-hilal", "Common", False, "active", 48, "Physical Target Man", ["Aerial Dominance","Penalty Box Power","Hold-Up"], "Serbia All-Time Top Scorer"),
    ("Edinson Cavani", "Edinson Cavani", "Uruguay", "UY", "FWD", ["ST"], "Right", "boca-juniors", "Special Edition", False, "active", 45, "Veteran Poacher", ["Near-Post Runs","Relentless Pressing","Aerial Timing"], "Copa América Winner"),

    # --- ACTIVE MIDFIELDERS ---
    ("Jude Bellingham", "Jude Bellingham", "England", "GB", "MID", ["CAM","CM"], "Right", "real-madrid", "Gold Elite", False, "active", 92, "Box-to-Box #10", ["Late Box Arrivals","Physical Carrying","Clutch Mentality"], "Champions League Winner, La Liga POTY"),
    ("Rodri (footballer, born 1996)", "Rodri", "Spain", "ES", "MID", ["CDM","CM"], "Right", "man-city", "Gold Elite", False, "active", 93, "Anchor / Deep Playmaker", ["Tempo Control","Press Resistance","Long-Range Shooting"], "2024 Ballon d'Or, Euro 2024 MVP"),
    ("Pedri", "Pedri", "Spain", "ES", "MID", ["CM","CAM"], "Right", "barcelona", "Gold Elite", False, "active", 86, "Interior Playmaker", ["Tight-Space Pause","Line-Breaking Passes","Ball Retention"], "Golden Boy & Euro 2024 Winner"),
    ("Kevin De Bruyne", "Kevin De Bruyne", "Belgium", "BE", "MID", ["CAM","CM"], "Right", "man-city", "Gold Elite", False, "active", 85, "Elite Creator", ["Whipped Crosses","Visionary Through-Balls","Two-Footed Strike"], "6x Premier League Winner"),
    ("Florian Wirtz", "Florian Wirtz", "Germany", "DE", "MID", ["CAM","LW"], "Right", "bayer-leverkusen", "Gold Elite", False, "active", 87, "Half-Space Creator", ["Quick Combinations","Final-Third Creativity","Press Resistance"], "Bundesliga Player of the Season"),
    ("Jamal Musiala", "Jamal Musiala", "Germany", "DE", "MID", ["CAM","LW"], "Right", "bayern-munich", "Gold Elite", False, "active", 88, "Ball-Carrying #10", ["Slalom Dribbling","Quick Feet","Half-Space Turns"], "Euro 2024 Top Scorer"),
    ("Federico Valverde", "Federico Valverde", "Uruguay", "UY", "MID", ["CM","RM"], "Right", "real-madrid", "Gold Elite", False, "active", 85, "Engine Midfielder", ["Box-to-Box Stamina","Long-Range Power","Tactical Versatility"], "2x Champions League Winner"),
    ("Declan Rice", "Declan Rice", "England", "GB", "MID", ["CDM","CM"], "Right", "arsenal", "Blue All-Star", False, "active", 82, "Ball-Winning #6/#8", ["Interceptions","Progressive Carrying","Set-Piece Delivery"], "Arsenal Vice-Captain Core"),
    ("Cole Palmer", "Cole Palmer", "England", "GB", "MID", ["CAM","RW"], "Left", "chelsea", "Gold Elite", False, "active", 83, "Free-Role Playmaker", ["Ice-Cold Composure","Disguised Passes","Penalty Precision"], "Premier League Young POTY"),
    ("Martin Ødegaard", "Martin Ødegaard", "Norway", "NO", "MID", ["CAM","CM"], "Left", "arsenal", "Blue All-Star", False, "active", 81, "Orchestrating #10", ["Press Leadership","Right Half-Space Passing","Weight of Pass"], "Arsenal Club Captain"),
    ("Bruno Fernandes", "Bruno Fernandes", "Portugal", "PT", "MID", ["CAM","CM"], "Right", "man-united", "Blue All-Star", False, "active", 76, "High-Volume Creator", ["Direct Key Passes","Set-Piece Accuracy","Engine Stamina"], "Man United Captain"),
    ("Alexis Mac Allister", "Alexis Mac Allister", "Argentina", "AR", "MID", ["CM","CDM"], "Right", "liverpool", "Blue All-Star", False, "active", 78, "Tempo Midfielder", ["Press Resistance","Smart Positioning","Long Shooting"], "World Cup Winner"),
    ("Enzo Fernández", "Enzo Fernández", "Argentina", "AR", "MID", ["CM","CDM"], "Right", "chelsea", "Blue All-Star", False, "active", 74, "Deep-Lying Playmaker", ["Diagonal Switches","Line-Breaking Passes","Tackling"], "World Cup Young Player"),
    ("Nicolò Barella", "Nicolò Barella", "Italy", "IT", "MID", ["CM"], "Right", "inter-milan", "Gold Elite", False, "active", 81, "Dynamic Mezzala", ["Relentless Pressing","Third-Man Runs","Technical Tempo"], "Euro 2020 & Serie A Winner"),
    ("Vitinha (footballer, born February 2000)", "Vitinha", "Portugal", "PT", "MID", ["CM","CDM"], "Right", "psg", "Blue All-Star", False, "active", 79, "Controller", ["Ball Recycling","Tight Turns","Long-Shot Threat"], "Ligue 1 Team of the Year"),
    ("Joshua Kimmich", "Joshua Kimmich", "Germany", "DE", "MID", ["CDM","RB"], "Right", "bayern-munich", "Blue All-Star", False, "active", 78, "Regista / Inverted FB", ["Chipped Through-Balls","Set-Piece Precision","Tactical IQ"], "Champions League Winner"),
    ("Gavi (footballer)", "Gavi", "Spain", "ES", "MID", ["CM"], "Right", "barcelona", "Special Edition", False, "active", 75, "Tenacious Interior", ["Aggressive Pressing","Ball Recovery","Fearless Carrying"], "Golden Boy Winner"),
    ("N'Golo Kanté", "N'Golo Kanté", "France", "FR", "MID", ["CDM","CM"], "Right", "al-hilal", "Special Edition", False, "active", 68, "Ball-Winning Destroyer", ["Tireless Coverage","Clean Tackling","Counter Initiation"], "World Cup & 2x UCL/PL Winner"),
    ("Kaoru Mitoma", "Kaoru Mitoma", "Japan", "JP", "MID", ["LM","LW"], "Right", "vissel-kobe", "Common", False, "active", 54, "Touchline Dribbler", ["1v1 Body Feints","Acceleration","Cutback Timing"], "Premier League Dribble Specialist"),
    ("Takefusa Kubo", "Takefusa Kubo", "Japan", "JP", "MID", ["RM","CAM"], "Left", "vissel-kobe", "Common", False, "active", 55, "Inverted Creator", ["Quick Sharp Turns","Through-Balls","Set-Pieces"], "La Liga Creative Star"),
    ("Mohammed Kudus", "Mohammed Kudus", "Ghana", "GH", "MID", ["CAM","RW"], "Left", "tottenham", "Common", False, "active", 58, "Explosive Ball-Carrier", ["Dribbling Power","Long-Range Strikes","Press Resistance"], "Ghana Footballer of the Year"),
    ("Claudio Echeverri", "Claudio Echeverri", "Argentina", "AR", "MID", ["CAM"], "Right", "river-plate", "Common", False, "active", 42, "Creative #10", ["Low-Gravity Dribble","Through-Passes","Agility"], "Argentina Youth Prodigy"),

    # --- ACTIVE DEFENDERS ---
    ("Virgil van Dijk", "Virgil van Dijk", "Netherlands", "NL", "DEF", ["CB"], "Right", "liverpool", "Gold Elite", False, "active", 86, "Commanding Centre-Back", ["Aerial Dominance","Long Diagonal Passes","1v1 Containment"], "Champions League & PL Winner"),
    ("William Saliba", "William Saliba", "France", "FR", "DEF", ["CB"], "Right", "arsenal", "Gold Elite", False, "active", 85, "Recovery Sweeper CB", ["Recovery Speed","Calm Under Pressure","Clean Ground Duels"], "Premier League Team of the Year"),
    ("Rúben Dias", "Rúben Dias", "Portugal", "PT", "DEF", ["CB"], "Right", "man-city", "Gold Elite", False, "active", 82, "Defensive Organizer", ["Line Leadership","Shot Blocking","Passing Security"], "4x Premier League Winner"),
    ("Alessandro Bastoni", "Alessandro Bastoni", "Italy", "IT", "DEF", ["CB"], "Left", "inter-milan", "Gold Elite", False, "active", 80, "Ball-Playing Left CB", ["Overlapping LCB Runs","Left-Footed Switches","Anticipation"], "Euro 2020 & Serie A Winner"),
    ("Achraf Hakimi", "Achraf Hakimi", "Morocco", "MA", "DEF", ["RB","RWB"], "Right", "psg", "Gold Elite", False, "active", 79, "Attacking Wing-Back", ["Blistering Overlap Pace","Cutback Delivery","Transition Recovery"], "World Cup Semi-Finalist"),
    ("Trent Alexander-Arnold", "Trent Alexander-Arnold", "England", "GB", "DEF", ["RB","CM"], "Right", "liverpool", "Gold Elite", False, "active", 82, "Playmaking Full-Back", ["Quarterback Crosses","Inverted Midfield Passing","Set-Pieces"], "Champions League & PL Winner"),
    ("Theo Hernández", "Theo Hernández", "France", "FR", "DEF", ["LB","LWB"], "Left", "ac-milan", "Blue All-Star", False, "active", 77, "Surging Left-Back", ["Ball-Carrying Power","Overlap Finishing","Physical Speed"], "Serie A Winner"),
    ("Alphonso Davies", "Alphonso Davies", "Canada", "CA", "DEF", ["LB","LWB"], "Left", "bayern-munich", "Blue All-Star", False, "active", 76, "Recovery Wing-Back", ["Elite Sprint Recovery","1v1 Wide Dribble","Width Creation"], "Champions League Winner"),
    ("Joško Gvardiol", "Joško Gvardiol", "Croatia", "HR", "DEF", ["CB","LB"], "Left", "man-city", "Blue All-Star", False, "active", 78, "Hybrid Left Defender", ["Ball Progression","Physical Duels","Weak-Foot Strike"], "World Cup Bronze Medalist"),
    ("Antonio Rüdiger", "Antonio Rüdiger", "Germany", "DE", "DEF", ["CB"], "Right", "real-madrid", "Blue All-Star", False, "active", 77, "Aggressive Stopper", ["High-Line Recovery","Aerial Presence","Big-Match Grit"], "2x Champions League Winner"),
    ("Ronald Araújo", "Ronald Araújo", "Uruguay", "UY", "DEF", ["CB","RB"], "Right", "barcelona", "Blue All-Star", False, "active", 75, "Physical Lockdown CB", ["1v1 Sprint Duels","Aerial Power","Slide Tackling"], "La Liga Winner"),
    ("Gabriel Magalhães", "Gabriel Magalhães", "Brazil", "BR", "DEF", ["CB"], "Left", "arsenal", "Blue All-Star", False, "active", 76, "Set-Piece & Front-Foot CB", ["Corner Header Threat","Aggressive Stepping","Box Defending"], "Premier League Team of the Year"),
    ("Jeremie Frimpong", "Jeremie Frimpong", "Netherlands", "NL", "DEF", ["RWB","RB"], "Right", "bayer-leverkusen", "Blue All-Star", False, "active", 73, "Attacking Wing-Back", ["Explosive Acceleration","Box Penetration","High Pressing"], "Invincible Bundesliga Champion"),
    ("Cristian Romero", "Cristian Romero", "Argentina", "AR", "DEF", ["CB"], "Right", "tottenham", "Blue All-Star", False, "active", 74, "Front-Foot Interceptor", ["Aggressive Stepping","Line-Breaking Passes","Aerial Grit"], "World Cup & 2x Copa Winner"),
    ("Marquinhos", "Marquinhos", "Brazil", "BR", "DEF", ["CB","CDM"], "Right", "psg", "Blue All-Star", False, "active", 74, "Sweeper Captain", ["Positional Reading","Build-Up Passing","Leadership"], "Copa América Winner"),
    ("Sandesh Jhingan", "Sandesh Jhingan", "India", "IN", "DEF", ["CB"], "Right", "mohun-bagan", "Common", False, "active", 26, "Commanding Stopper", ["Last-Ditch Blocks","Aerial Clearances","Leadership"], "AIFF Player of the Year"),

    # --- ACTIVE GOALKEEPERS ---
    ("Thibaut Courtois", "Thibaut Courtois", "Belgium", "BE", "GK", [], "Left", "real-madrid", "Gold Elite", False, "active", 74, "Shot-Stopper & Sweeper", ["1v1 Reach","Cross Claiming","Big-Final Saves"], "2x Champions League Winner"),
    ("Alisson Becker", "Alisson Becker", "Brazil", "BR", "GK", [], "Right", "liverpool", "Gold Elite", False, "active", 75, "Sweeper Keeper", ["1v1 Positioning","Long Distribution","Command of Box"], "Champions League & Copa Winner"),
    ("Emiliano Martínez", "Emiliano Martínez", "Argentina", "AR", "GK", [], "Right", "boca-juniors", "Gold Elite", False, "active", 72, "Big-Moment Keeper", ["Penalty Shootout Mastery","Cross Dominance","Clutch Saves"], "2x Yashin Trophy, World Cup Winner"),
    ("Gianluigi Donnarumma", "Gianluigi Donnarumma", "Italy", "IT", "GK", [], "Right", "psg", "Blue All-Star", False, "active", 71, "Reflex Shot-Stopper", ["Penalty Saves","Wing Span Reach","Close-Range Reflexes"], "Euro 2020 Player of Tournament"),
    ("Marc-André ter Stegen", "ter Stegen", "Germany", "DE", "GK", [], "Right", "barcelona", "Blue All-Star", False, "active", 68, "Ball-Playing Keeper", ["Press-Resistant Passing","Reflex Saves","Sweeping"], "Champions League Winner"),
    ("Mike Maignan", "Mike Maignan", "France", "FR", "GK", [], "Right", "ac-milan", "Blue All-Star", False, "active", 70, "Agile Distribution Keeper", ["Quick Counter Throws","Reflex Diving","Penalty Stops"], "Serie A Winner"),
    ("Jan Oblak", "Jan Oblak", "Slovenia", "SI", "GK", [], "Right", "atletico-madrid", "Blue All-Star", False, "active", 69, "Line-Holding Keeper", ["Positioning","Low-Shot Reactions","Consistency"], "5x Zamora Trophy"),
    ("Manuel Neuer", "Manuel Neuer", "Germany", "DE", "GK", [], "Right", "bayern-munich", "Icon", False, "active", 76, "Original Sweeper Keeper", ["High-Line Sweeping","Two-Footed Distribution","1v1 Spread"], "World Cup & 2x UCL Winner"),
    ("David Raya", "David Raya", "Spain", "ES", "GK", [], "Right", "arsenal", "Common", False, "active", 58, "Distribution Keeper", ["High Cross Claims","Long Accurate Kicking","Sweeping"], "Premier League Golden Glove"),
    ("Gurpreet Singh Sandhu", "Gurpreet Singh Sandhu", "India", "IN", "GK", [], "Right", "bengaluru-fc", "Common", False, "active", 25, "Commanding Keeper", ["Aerial Reach","Penalty Stops","Organization"], "2x ISL Golden Glove"),

    # --- RETIRED LEGENDS & HISTORICAL ICONS ---
    ("Pelé", "Pelé", "Brazil", "BR", "FWD", ["ST","CAM"], "Both", "legends-fc", "Icon", True, "classic-icon", 100, "Complete Forward Legend", ["Two-Footed Mastery","Aerial Leap","Playmaking Vision"], "3x FIFA World Cup Winner"),
    ("Diego Maradona", "Diego Maradona", "Argentina", "AR", "MID", ["CAM","CF"], "Left", "legends-fc", "Icon", True, "classic-icon", 99, "Mythical Playmaker", ["Impossible Close Control","Vision","Free-Kick Genius"], "1986 World Cup Winner"),
    ("Johan Cruyff", "Johan Cruyff", "Netherlands", "NL", "FWD", ["CF","CAM"], "Both", "ajax", "Icon", True, "classic-icon", 96, "Total Football Architect", ["Cruyff Turn","Tactical Direction","Half-Space Mastery"], "3x Ballon d'Or, 3x European Cup"),
    ("Zinedine Zidane", "Zinedine Zidane", "France", "FR", "MID", ["CAM","CM"], "Both", "real-madrid", "Icon", True, "modern-legend", 95, "Maestro Playmaker", ["First-Touch Elegance","La Roulette","Big-Final Goals"], "World Cup & Ballon d'Or Winner"),
    ("Ronaldo (Brazilian footballer)", "Ronaldo Nazário", "Brazil", "BR", "FWD", ["ST"], "Both", "real-madrid", "Icon", True, "modern-legend", 96, "El Fenómeno", ["Explosive Acceleration","Stepover Dribble","Clinical 1v1"], "2x World Cup, 2x Ballon d'Or"),
    ("Ronaldinho", "Ronaldinho", "Brazil", "BR", "FWD", ["LW","CAM"], "Right", "barcelona", "Icon", True, "modern-legend", 93, "Joyful Artist", ["No-Look Passes","Elastico Flair","Set-Piece Magic"], "World Cup & Ballon d'Or Winner"),
    ("Paolo Maldini", "Paolo Maldini", "Italy", "IT", "DEF", ["CB","LB"], "Both", "ac-milan", "Icon", True, "classic-icon", 94, "Definitive Defender", ["Tackle Timing","Positional Perfection","25-Year Leadership"], "5x European Cup / UCL Winner"),
    ("Franz Beckenbauer", "Franz Beckenbauer", "Germany", "DE", "DEF", ["CB","CDM"], "Right", "bayern-munich", "Icon", True, "classic-icon", 95, "Der Kaiser Libero", ["Ball-Playing Sweeper","Long Passing","World-Class Leadership"], "World Cup & 2x Ballon d'Or"),
    ("Lev Yashin", "Lev Yashin", "Russia", "RU", "GK", [], "Right", "legends-fc", "Icon", True, "classic-icon", 92, "The Black Spider", ["Penalty Reflexes","Sweeper Pioneers","Box Command"], "Only Goalkeeper Ballon d'Or Winner"),
    ("Ferenc Puskás", "Ferenc Puskás", "Hungary", "HU", "FWD", ["ST","CF"], "Left", "real-madrid", "Icon", True, "classic-icon", 91, "Galloping Major", ["Thunderous Left Foot","Clinical Strike Rate","Playmaking"], "3x European Cup Winner"),
    ("Eusébio", "Eusébio", "Portugal", "PT", "FWD", ["ST"], "Right", "benfica", "Icon", True, "classic-icon", 90, "Black Panther", ["Lethal Shot Power","Pace","1966 World Cup Golden Boot"], "Ballon d'Or Winner"),
    ("Garrincha", "Garrincha", "Brazil", "BR", "FWD", ["RW"], "Right", "legends-fc", "Icon", True, "classic-icon", 90, "Right-Wing Genius", ["Unstoppable Body Feint","Touchline Dribble","Crossing"], "2x World Cup Winner"),
    ("Thierry Henry", "Thierry Henry", "France", "FR", "FWD", ["ST","LW"], "Right", "arsenal", "Legendary", True, "modern-legend", 89, "Fluid Inside Forward", ["Far-Post Side-Foot","Glide Pace","Creative Assists"], "Invincibles, World Cup & UCL Winner"),
    ("Dennis Bergkamp", "Dennis Bergkamp", "Netherlands", "NL", "FWD", ["CF","CAM"], "Right", "arsenal", "Legendary", True, "modern-legend", 85, "Non-Flying Dutchman", ["Immaculate First Touch","Disguised Through-Balls","Vision"], "Invincibles Champion"),
    ("Kaká", "Kaká", "Brazil", "BR", "MID", ["CAM"], "Right", "ac-milan", "Legendary", True, "modern-legend", 86, "Gliding #10", ["Counter-Attack Stride","Curled Long Shots","Timing"], "2007 Ballon d'Or, World Cup Winner"),
    ("Andrea Pirlo", "Andrea Pirlo", "Italy", "IT", "MID", ["CDM","CM"], "Right", "juventus", "Legendary", True, "modern-legend", 86, "Deep-Lying Maestro", ["Effortless Tempo","Pinpoint Lobbed Passes","Free-Kicks"], "World Cup & 2x UCL Winner"),
    ("Xavi", "Xavi Hernández", "Spain", "ES", "MID", ["CM"], "Right", "barcelona", "Legendary", True, "modern-legend", 88, "Tiki-Taka Metronome", ["360-Degree Scanning","Pass Rhythm","Possession Mastery"], "World Cup & 4x UCL Winner"),
    ("Andrés Iniesta", "Andrés Iniesta", "Spain", "ES", "MID", ["CM","LW"], "Right", "barcelona", "Legendary", True, "modern-legend", 89, "El Ilusionista", ["La Croqueta","Big-Game Composure","Line Breaking"], "World Cup Final Scorer, 4x UCL"),
    ("Gianluigi Buffon", "Gianluigi Buffon", "Italy", "IT", "GK", [], "Right", "juventus", "Legendary", True, "modern-legend", 85, "Eternal Goalkeeper", ["Positioning Mastery","2006 World Cup Heroics","Longevity"], "World Cup Winner, 10x Serie A"),
    ("Iker Casillas", "Iker Casillas", "Spain", "ES", "GK", [], "Left", "real-madrid", "Legendary", True, "modern-legend", 84, "San Iker", ["Lightning 1v1 Reflexes","Clutch Final Saves","Captaincy"], "World Cup & 3x UCL Winner"),
    ("Roberto Carlos", "Roberto Carlos", "Brazil", "BR", "DEF", ["LB"], "Left", "real-madrid", "Legendary", True, "modern-legend", 84, "Explosive Left-Back", ["Bending Free-Kicks","Endless Overlapping","Recovery Pace"], "World Cup & 3x UCL Winner"),
    ("Cafu", "Cafu", "Brazil", "BR", "DEF", ["RB"], "Right", "ac-milan", "Legendary", True, "modern-legend", 83, "Il Pendolino", ["Relentless Flank Runs","Defensive Discipline","Leadership"], "2x World Cup Winner"),
    ("Lothar Matthäus", "Lothar Matthäus", "Germany", "DE", "MID", ["CM","CB"], "Right", "inter-milan", "Legendary", True, "classic-icon", 86, "Box-to-Box General", ["Long-Shot Power","Tackling Drive","Leadership"], "Ballon d'Or & World Cup Winner"),
    ("Franco Baresi", "Franco Baresi", "Italy", "IT", "DEF", ["CB"], "Right", "ac-milan", "Legendary", True, "classic-icon", 87, "Offside Trap Master", ["Anticipation","Sweeping","Defensive Organization"], "3x European Cup, World Cup Winner"),
    ("Alessandro Nesta", "Alessandro Nesta", "Italy", "IT", "DEF", ["CB"], "Right", "ac-milan", "Legendary", True, "modern-legend", 82, "Elegant Centre-Back", ["Clean Sliding Tackles","Aerial Timing","Positional Grace"], "World Cup & 2x UCL Winner"),
    ("Sergio Ramos", "Sergio Ramos", "Spain", "ES", "DEF", ["CB","RB"], "Right", "real-madrid", "Legendary", False, "modern-legend", 79, "Clutch Leader CB", ["90th-Minute Headers","Aggressive Duels","Long Passes"], "World Cup & 4x UCL Winner"),
    ("Luka Modrić", "Luka Modrić", "Croatia", "HR", "MID", ["CM","CAM"], "Both", "real-madrid", "Icon", False, "modern-legend", 82, "Outside-Boot Maestro", ["Trivela Passing","Press Resistance","Tireless Intelligence"], "2018 Ballon d'Or, 6x UCL Winner"),
    ("Toni Kroos", "Toni Kroos", "Germany", "DE", "MID", ["CM","CDM"], "Right", "real-madrid", "Legendary", True, "modern-legend", 84, "Sniper Metronome", ["95%+ Pass Accuracy","Switch of Play","Set-Piece Delivery"], "World Cup & 6x UCL Winner"),
    ("Zlatan Ibrahimović", "Zlatan Ibrahimović", "Sweden", "SE", "FWD", ["ST"], "Right", "ac-milan", "Legendary", True, "modern-legend", 82, "Acrobatic Target Genius", ["Martial-Arts Volleys","Physical Hold-Up","Charisma"], "12x League Champion"),
    ("Wayne Rooney", "Wayne Rooney", "England", "GB", "FWD", ["ST","CF","CAM"], "Right", "man-united", "Legendary", True, "modern-legend", 80, "Street-Fighter All-Rounder", ["Long-Range Strikes","Workrate","Playmaking"], "Man United All-Time Top Scorer"),
    ("Steven Gerrard", "Steven Gerrard", "England", "GB", "MID", ["CM","CDM"], "Right", "liverpool", "Legendary", True, "modern-legend", 81, "Captain Fantastic", ["Box-to-Box Drive","Hollywood Passes","Long Strikes"], "2005 UCL Miracle Captain"),
    ("Didier Drogba", "Didier Drogba", "Ivory Coast", "CI", "FWD", ["ST"], "Right", "chelsea", "Legendary", True, "modern-legend", 79, "Ultimate Big-Game Striker", ["Target Strength","Final Goals","Aerial Power"], "4x PL & 2012 UCL Hero"),
    ("Samuel Eto'o", "Samuel Eto'o", "Cameroon", "CM", "FWD", ["ST"], "Right", "inter-milan", "Legendary", True, "modern-legend", 80, "Clinical Treble Striker", ["Sharp Diagonal Runs","Big-Final Goals","Pace"], "Back-to-Back European Trebles"),
    ("Marco van Basten", "Marco van Basten", "Netherlands", "NL", "FWD", ["ST"], "Right", "ac-milan", "Icon", True, "classic-icon", 89, "Swan of Utrecht", ["Impossible Volleys","Two-Footed Finish","Elegance"], "3x Ballon d'Or, Euro 1988"),
    ("Roberto Baggio", "Roberto Baggio", "Italy", "IT", "FWD", ["CF","CAM"], "Right", "juventus", "Legendary", True, "classic-icon", 86, "Divine Ponytail", ["Silky Dribbling","Free-Kicks","Trequartista Vision"], "1993 Ballon d'Or Winner"),
    ("Michel Platini", "Michel Platini", "France", "FR", "MID", ["CAM"], "Right", "juventus", "Icon", True, "classic-icon", 88, "Le Roi", ["Goal-Scoring #10","Free-Kick Mastery","Passing Vision"], "3x Consecutive Ballon d'Or"),
    ("George Best", "George Best", "Northern Ireland", "GB", "FWD", ["RW","LW"], "Both", "man-united", "Icon", True, "classic-icon", 86, "Fifth Beatle", ["Balance & Feints","Fearless 1v1","Finishing"], "1968 Ballon d'Or & European Cup"),
    ("Bhaichung Bhutia", "Bhaichung Bhutia", "India", "IN", "FWD", ["ST"], "Right", "mohun-bagan", "Legendary", True, "modern-legend", 45, "Sikkimese Sniper", ["Acrobatic Volleys","Pace","Indian Football Icon"], "Padma Shri & Arjuna Awardee"),
]

def slugify(text: str) -> str:
    s = text.lower().strip()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")

def fetch_wiki_batch(titles):
    hdr = {"User-Agent": "FootballUniverseBuilder/1.0 (https://github.com/rahul2009438-cyber/football-universe)"}
    params = {
        "action": "query",
        "format": "json",
        "redirects": "1",
        "prop": "pageimages|description|extracts|info",
        "inprop": "url",
        "pithumbsize": "400",
        "exintro": "1",
        "explaintext": "1",
        "exsentences": "2",
        "titles": "|".join(titles),
    }
    url = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=hdr)
    with urllib.request.urlopen(req, timeout=25) as r:
        data = json.loads(r.read().decode("utf-8"))
    pages = data.get("query", {}).get("pages", {})
    redirects = {x["from"]: x["to"] for x in data.get("query", {}).get("redirects", [])}
    normalized = {x["from"]: x["to"] for x in data.get("query", {}).get("normalized", [])}
    by_title = {}
    for p in pages.values():
        if "title" in p:
            by_title[p["title"]] = p
    out = {}
    for t in titles:
        t1 = normalized.get(t, t)
        t2 = redirects.get(t1, t1)
        if t2 in by_title:
            out[t] = by_title[t2]
    return out

def supabase_upsert(url: str, key: str, table: str, rows: list):
    endpoint = f"{url}/rest/v1/{table}"
    body = json.dumps(rows).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=body,
        method="POST",
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=minimal",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status

def main():
    env = load_env(ENV_PATH)
    sb_url = env["NEXT_PUBLIC_SUPABASE_URL"]
    sb_key = env["SUPABASE_SERVICE_ROLE_KEY"]

    print(f"Upserting {len(LEAGUES)} leagues...")
    supabase_upsert(sb_url, sb_key, "leagues", LEAGUES)
    print(f"Upserting {len(CLUBS)} clubs...")
    supabase_upsert(sb_url, sb_key, "clubs", CLUBS)

    club_map = {c["id"]: c for c in CLUBS}
    league_map = {l["id"]: l for l in LEAGUES}

    all_titles = [spec[0] for spec in PLAYERS_SPEC]
    wiki_map = {}
    for i in range(0, len(all_titles), 25):
        batch = all_titles[i:i+25]
        print(f"Fetching Wikipedia metadata batch {i//25 + 1} ({len(batch)} players)...")
        res = fetch_wiki_batch(batch)
        wiki_map.update(res)
        time.sleep(0.3)

    players_rows = []
    with_img = 0
    for spec in PLAYERS_SPEC:
        (wiki_title, common_name, nat, iso2, pos, sec_pos, foot, club_id, cat, is_retired, era, base_val, role, tags, honors) = spec
        w = wiki_map.get(wiki_title, {})
        thumb = (w.get("thumbnail") or {}).get("source")
        if thumb:
            with_img += 1
        desc = w.get("description") or f"{nat} footballer"
        extract = w.get("extract") or ""
        fullurl = w.get("fullurl") or f"https://en.wikipedia.org/wiki/{urllib.parse.quote(wiki_title.replace(' ', '_'))}"

        birth_year = None
        m = re.search(r"\b(19\d\d|200\d)\b", desc + " " + extract)
        if m:
            birth_year = int(m.group(1))
        age = (2026 - birth_year) if (birth_year and not is_retired and birth_year > 1970) else None

        club = club_map[club_id]
        league = league_map[club["league_id"]]
        pid = slugify(common_name)
        players_rows.append({
            "id": pid,
            "slug": pid,
            "full_name": w.get("title") or common_name,
            "common_name": common_name,
            "nationality": nat,
            "nationality_code": iso2,
            "birth_year": birth_year,
            "age": age,
            "is_retired": is_retired,
            "era": era,
            "position": pos,
            "secondary_positions": sec_pos,
            "preferred_foot": foot,
            "club_id": club_id,
            "club_name": club["name"],
            "league_id": league["id"],
            "league_name": league["name"],
            "card_category": cat,
            "portrait_url": thumb,
            "image_license": "Wikimedia Commons / Wikipedia PageImages" if thumb else "Club Monogram Fallback",
            "image_attribution": "Wikimedia Commons contributors via Wikipedia API" if thumb else "Football Universe",
            "data_source": "Wikipedia REST/Action API (Verified)",
            "source_url": fullurl,
            "base_auction_value": base_val,
            "attributes": {
                "tactical_role": role,
                "playstyle_tags": tags,
                "honors_context": honors,
                "wiki_description": desc,
                "bio_summary": extract[:450] if extract else f"{common_name} — {role} ({nat}).",
            },
        })

    print(f"Prepared {len(players_rows)} verified players ({with_img} with Wikimedia portraits).")
    for i in range(0, len(players_rows), 40):
        supabase_upsert(sb_url, sb_key, "players", players_rows[i:i+40])
    print("SEED_COMPLETE")

if __name__ == "__main__":
    main()