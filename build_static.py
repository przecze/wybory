"""Precompute everything the Streamlit app computed, for the static site in static/.

    python build_static.py        # writes static/data.json and static/i18n.json

The numbers come from the same functions as app.py (d'Hondt per district with the 5% threshold,
the "what if" simulations, entropy per list), so the static page shows exactly what the app showed.
"""
import json
import sys
import types
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).parent

# translations.py imports streamlit only for get_lang(); stub it so we can read the dictionaries.
sys.modules.setdefault("streamlit", types.SimpleNamespace(query_params={}))
sys.path.insert(0, str(HERE))
from translations import PL, EN  # noqa: E402

MANDATES = {1: 12, 2: 8, 3: 14, 4: 12, 5: 13, 6: 15, 7: 12, 8: 12, 9: 10, 10: 9, 11: 12, 12: 8, 13: 14,
            14: 10, 15: 9, 16: 10, 17: 9, 18: 12, 19: 20, 20: 12, 21: 12, 22: 11, 23: 15, 24: 14, 25: 12,
            26: 14, 27: 9, 28: 7, 29: 9, 30: 9, 31: 12, 32: 9, 33: 16, 34: 8, 35: 10, 36: 12, 37: 9,
            38: 9, 39: 10, 40: 8, 41: 12}
COLORS = {1: '#FF0000', 2: '#008000', 3: '#FF00FF', 4: '#0000FF', 5: '#000000', 6: '#FFD700', 7: '#ADD8E6'}
UNIFIED = 99

# Strings only the static page needs (masthead, footer).
EXTRA = {
    "pl": {"eyebrow": "Wybory do Sejmu RP · 15 października 2023",
           "dek": "Ciekawostki z oficjalnych wyników PKW: kto przegrał z pierwszego miejsca, kto wszedł z najmniejszą "
                  "liczbą głosów i co by było, gdyby.",
           "footer_source": "Źródło danych", "footer_code": "kod źródłowy", "tab_list": "Artykuły",
           "col_seats": "Mandaty", "col_change": "Zmiana"},
    "en": {"eyebrow": "Polish parliamentary election · 15 October 2023",
           "dek": "Trivia from the official PKW results: who lost from first place, who got in with the fewest votes, "
                  "and what could have been.",
           "footer_source": "Data source", "footer_code": "source code", "tab_list": "Articles",
           "col_seats": "Seats", "col_change": "Change"},
}


def process_sheet(sheet_name, file_path):
    df = pd.read_excel(file_path, sheet_name=sheet_name)
    m = df.melt(id_vars=['Nr okręgu'], value_vars=df.columns[3:], var_name='cp', value_name='votes')
    m['candidate name'] = m['cp'].str.extract(r'^(.*) -')
    m['list'] = m['cp'].str.extract(r'- (.*)$')
    m['position on list'] = m.groupby('list').cumcount() + 1
    m['district'] = sheet_name
    return m[['district', 'list', 'position on list', 'candidate name', 'votes']]


def load_results():
    path = HERE / 'wyniki_gl_na_kandydatow_po_okregach_sejm_utf8.xlsx'
    sheets = pd.ExcelFile(path).sheet_names
    df = pd.concat([process_sheet(s, path) for s in sheets], ignore_index=True)
    lists = {name: i + 1 for i, name in df['list'].drop_duplicates().reset_index(drop=True).items()}
    df['list_num'] = df['list'].map(lists)
    df['district'] = df['district'].str.split().str[-1].astype(int)
    return df


def dhondt(input_df):
    """Same algorithm as app.py's get_dhondt_seats."""
    input_df = input_df.copy()
    total = input_df['votes'].sum()
    per_list = input_df.groupby('list')['votes'].sum()
    above = per_list[per_list > total * 0.05].index
    input_df['seat_won'] = False
    dfa = input_df[input_df['list'].isin(above)].copy()
    for district, mandates in MANDATES.items():
        dc = dfa[dfa['district'] == district].copy()
        dc['seat_won'] = False
        seats = {l: 0 for l in dc['list'].unique()}
        for _ in range(mandates):
            dc['q'] = dc.groupby('list')['votes'].transform('sum') / (dc['list'].map(seats) + 1)
            idx = dc[~dc['seat_won']].sort_values(by=['q', 'votes'], ascending=False).index[0]
            dc.loc[idx, 'seat_won'] = True
            w = dc.loc[idx]
            seats[w['list']] += 1
            input_df.loc[(input_df['list'] == w['list']) & (input_df['district'] == district) &
                         (input_df['candidate name'] == w['candidate name']) &
                         (input_df['position on list'] == w['position on list']), 'seat_won'] = True
    return input_df['seat_won']


def seat_table(df_sim, base=None):
    s = df_sim[df_sim.seat_won].groupby(['list', 'list_num']).size().to_frame('seats').reset_index()
    rows = []
    for _, r in s.iterrows():
        row = {"list": r['list'], "num": int(r['list_num']), "seats": int(r['seats'])}
        if base is not None:
            row["diff"] = int(r['seats'] - base.get(int(r['list_num']), 0))
        rows.append(row)
    return rows


def main():
    df = load_results()
    df['seat_won'] = dhondt(df)
    female = lambda name: name[-1] == 'a'  # same heuristic as the app

    # --- candidates (compact) ---
    cands = [[int(r.district), int(r.list_num), int(r['position on list']), r['candidate name'], int(r.votes),
              bool(r.seat_won)] for _, r in df.iterrows()]
    lists = (df.groupby(['list', 'list_num']).votes.sum().reset_index().sort_values('votes', ascending=False))
    lists_out = [{"name": r['list'], "num": int(r.list_num), "votes": int(r.votes),
                  "color": COLORS.get(int(r.list_num))} for _, r in lists.iterrows()]

    # --- simulator ---
    base_rows = seat_table(df)
    base = {r["num"]: r["seats"] for r in base_rows}
    base[UNIFIED] = sum(base.get(n, 0) for n in (2, 3, 6))
    sims = {"base": base_rows}
    for n in (3, 2, 5):
        d = df.copy()
        d.loc[d['list_num'].eq(n), 'votes'] = 0
        d['seat_won'] = dhondt(d)
        sims[f"below_{n}"] = seat_table(d, base)
    d = df.copy()
    d.loc[d['list_num'].isin((6, 2, 3)), 'list'] = '__unified__'
    d.loc[d['list_num'].isin((6, 2, 3)), 'list_num'] = UNIFIED
    d['seat_won'] = dhondt(d)
    sims["unified"] = seat_table(d, base)

    # --- rejected leaders ---
    df['any_seats'] = df.groupby(['district', 'list']).seat_won.transform('any')
    leads = df[df['position on list'].eq(1) & df.any_seats & ~df.seat_won]
    rejected = []
    for _, row in leads.iterrows():
        w = df[df.district.eq(row.district) & df['list'].eq(row['list']) & df.seat_won].iloc[0]
        rejected.append({"name": row['candidate name'], "f": female(row['candidate name']), "district": int(row.district),
                         "list": row['list'], "list_num": int(row.list_num), "votes": int(row.votes),
                         "winner": w['candidate name'], "winner_f": female(w['candidate name']),
                         "winner_pos": int(w['position on list']), "winner_votes": int(w.votes)})
    share = (df.groupby('position on list').votes.sum() / df.votes.sum())
    position_share = [[int(p), float(v)] for p, v in share.items() if p <= 20]

    # --- winners / losers ---
    won = df[df.seat_won]
    lost = df[~df.seat_won]
    bw = won.sort_values('votes').iloc[0]
    bl = lost.sort_values('votes').iloc[-1]
    pick = lambda r: {"name": r['candidate name'], "f": female(r['candidate name']), "votes": int(r.votes),
                      "list": r['list'], "district": int(r.district)}
    winners = {
        "biggest_winner": pick(bw),
        "avg_votes": int(won.votes.mean()),
        "lowest_winners": [pick(r) for _, r in won.sort_values('votes').head(10).iterrows()],
        "avg_per_party": [{"list": l, "votes": int(v)} for l, v in won.groupby('list').votes.mean().items()],
        "biggest_loser": pick(bl),
        "top_losers": [pick(r) for _, r in lost.sort_values('votes', ascending=False).head(10).iterrows()],
    }

    # --- entropy ---
    e = df[df['list_num'].isin(COLORS.keys())].copy()
    e['p'] = e['votes'] / e.groupby(['district', 'list']).votes.transform('sum')
    e['plogp'] = e['p'] * np.log(e['p'])
    ent = (-e.groupby(['district', 'list', 'list_num']).plogp.sum()).sort_values().rename('entropy').reset_index()
    ent = ent.join(e.groupby(['district', 'list_num']).votes.sum(), on=['district', 'list_num'])
    leader = e[e['position on list'].eq(1)].set_index(['district', 'list_num'])['candidate name'].rename('leader')
    ent = ent.join(leader, on=['district', 'list_num'])
    entropy = [{"district": int(r.district), "list": r['list'], "list_num": int(r.list_num),
                "entropy": round(float(r.entropy), 4), "votes": int(r.votes), "leader": r.leader}
               for _, r in ent.iterrows()]

    out = {"mandates": MANDATES, "lists": lists_out, "candidates": cands, "sims": sims, "rejected": rejected,
           "position_share": position_share, "winners": winners, "entropy": entropy,
           "candidate_count": int(len(df))}
    (HERE / 'static').mkdir(exist_ok=True)
    (HERE / 'static' / 'data.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    pl, en = dict(PL), dict(EN)
    pl.update(EXTRA["pl"]); en.update(EXTRA["en"])
    (HERE / 'static' / 'i18n.json').write_text(json.dumps({"pl": pl, "en": en}, ensure_ascii=False, indent=1))
    seats_total = sum(r["seats"] for r in base_rows)
    print(f"{len(cands)} candidates, {seats_total} seats, {len(rejected)} rejected leaders, "
          f"{len(entropy)} entropy rows -> static/data.json")


if __name__ == '__main__':
    main()
