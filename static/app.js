// Static version of the wybory Streamlit app. All numbers are precomputed by build_static.py.
(function () {
  "use strict";

  const params = new URLSearchParams(location.search);
  const LANG = params.get("lang") === "en" ? "en" : "pl";
  const VIEWS = ["rejected", "winners", "simulator", "entropy"];
  const VIEW_KEYS = { rejected: "view_rejected_leaders", winners: "view_biggest_winners",
                      simulator: "view_simulator", entropy: "view_entropy" };
  const GREY = "#9a9da8";
  let I18N, D, LISTS = {}, COLOR = {};

  // ---------------------------------------------------------------- text
  function t(key, vars) {
    let s = (I18N[LANG] && I18N[LANG][key]) || I18N.pl[key] || key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return s;
  }
  const g = (female, key, vars) => t(key + (female ? "_f" : "_m"), vars);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function md(s) {  // the few markdown bits the translations use: #### heading, **bold**, newlines
    let h = esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    if (h.startsWith("#### ")) return "<h4>" + h.slice(5) + "</h4>";
    return "<p>" + h.replace(/\n/g, "<br>") + "</p>";
  }
  const fmt = (n) => Number(n).toLocaleString(LANG === "pl" ? "pl-PL" : "en-GB");
  const el = (html) => { const d = document.createElement("div"); d.innerHTML = html; return d; };
  const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  // ---------------------------------------------------------------- charts
  function layout(extra) {
    const ink = cssVar("--ink"), muted = cssVar("--muted"), rule = cssVar("--rule");
    return Object.assign({
      paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)",
      font: { family: "Public Sans, system-ui, sans-serif", color: ink, size: 13 },
      margin: { l: 56, r: 16, t: 10, b: 50 },
      xaxis: { gridcolor: rule, zerolinecolor: rule, color: muted, automargin: true },
      yaxis: { gridcolor: rule, zerolinecolor: rule, color: muted, automargin: true },
      hoverlabel: { font: { family: "Public Sans, system-ui, sans-serif" } },
      showlegend: false,
    }, extra || {});
  }
  const CONFIG = { displayModeBar: false, responsive: true };
  function plot(node, data, extra) { Plotly.newPlot(node, data, layout(extra), CONFIG); }
  function chartDiv(cls) { const d = document.createElement("div"); d.className = "chart " + (cls || ""); return d; }

  function listBar(node, district, listNum) {
    const rows = D.candidates.filter((c) => c[0] === district && c[1] === listNum).sort((a, b) => a[2] - b[2]);
    plot(node, [{
      type: "bar", x: rows.map((r) => r[3]), y: rows.map((r) => r[4]),
      marker: { color: rows.map((r) => (r[5] ? COLOR[listNum] || GREY : fade(COLOR[listNum] || GREY))) },
      customdata: rows.map((r) => [r[2], r[5] ? "✓" : ""]),
      hovertemplate: "%{x}<br>" + t("col_position") + ": %{customdata[0]}<br>" + t("col_votes_received") +
        ": %{y:,}<br>%{customdata[1]}<extra></extra>",
    }], { xaxis: Object.assign(layout().xaxis, { tickangle: -50, tickfont: { size: 10 } }),
          yaxis: Object.assign(layout().yaxis, { title: { text: t("col_votes_received") } }),
          margin: { l: 64, r: 10, t: 10, b: 120 } });
  }
  function fade(hex) {  // lighter tint for candidates without a seat
    if (!hex || hex[0] !== "#") return GREY;
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g2 = (n >> 8) & 255, b = n & 255;
    return `rgba(${r},${g2},${b},0.35)`;
  }

  function table(headers, rows, numericCols) {
    const num = new Set(numericCols || []);
    return '<div class="tbl"><table><thead><tr>' +
      headers.map((h, i) => `<th${num.has(i) ? ' class="num"' : ""}>${esc(h)}</th>`).join("") +
      "</tr></thead><tbody>" +
      rows.map((r) => "<tr>" + r.map((c, i) => `<td${num.has(i) ? ' class="num"' : ""}>${c}</td>`).join("") + "</tr>").join("") +
      "</tbody></table></div>";
  }
  const swatch = (num) => `<span class="swatch" style="background:${COLOR[num] || GREY}"></span>`;

  // ---------------------------------------------------------------- views
  function viewRejected(root) {
    root.append(el(`<h2>${esc(t("rejected_header"))}</h2>`));
    const c = chartDiv("small"); root.append(c);
    plot(c, [{ type: "scatter", mode: "lines+markers", x: D.position_share.map((p) => p[0]),
      y: D.position_share.map((p) => p[1]), line: { color: cssVar("--red"), width: 3 }, marker: { size: 6 },
      hovertemplate: t("col_position_on_list") + " %{x}: %{y:.1%}<extra></extra>" }],
      { xaxis: Object.assign(layout().xaxis, { title: { text: t("col_position_on_list") }, dtick: 1 }),
        yaxis: Object.assign(layout().yaxis, { title: { text: t("col_vote_share") }, tickformat: ",.0%" }) });
    root.append(el(`<h3>${esc(t("rejected_question"))}</h3>` + md(t("rejected_answer", { count: D.rejected.length }))));
    D.rejected.forEach((r) => {
      const box = el(
        md(g(r.f, "rejected_no_seat", { name: r.name, district: r.district })) +
        md(g(r.f, "rejected_candidate_votes", { list: r.list, votes: fmt(r.votes) })) +
        md(g(r.winner_f, "rejected_winner", { name: r.winner, position: r.winner_pos })) +
        md(g(r.winner_f, "rejected_winner_votes", { name: r.winner, votes: fmt(r.winner_votes),
          diff: fmt(r.winner_votes - r.votes), loser: r.name })));
      box.className = "case";
      const det = document.createElement("details");
      det.innerHTML = `<summary>${esc(t("rejected_expander", { list_num: r.list_num, district: r.district }))}</summary>`;
      const cd = chartDiv("small"); det.append(cd);
      det.addEventListener("toggle", () => { if (det.open && !cd.dataset.done) { cd.dataset.done = 1; listBar(cd, r.district, r.list_num); } });
      box.append(det); root.append(box);
    });
  }

  function viewWinners(root) {
    const W = D.winners;
    const medal = "🏅";
    const bw = W.biggest_winner, bl = W.biggest_loser;
    root.append(el(`<div class="medal"><h3>${esc(t("winner_header", { emoji: medal, text: g(bw.f, "biggest_winner") }))}</h3>` +
      md(g(bw.f, "won_seat", { name: bw.name, votes: fmt(bw.votes) })) + `<p class="caption">${esc(t("congrats"))}</p></div>`));
    root.append(el(`<h3>${esc(t("avg_votes", { avg_votes: fmt(W.avg_votes) }))}</h3><p>${esc(t("dhondt_note"))}</p>`));
    root.append(el(table([t("col_name"), t("col_vote_count"), t("col_list_lower"), t("col_district_lower")],
      W.lowest_winners.map((r) => [esc(r.name), fmt(r.votes), esc(r.list), r.district]), [1, 3])));
    root.append(el(`<h3>${esc(t("avg_per_party"))}</h3>` + table([t("col_list"), t("col_votes")],
      W.avg_per_party.slice().sort((a, b) => a.votes - b.votes).map((r) => [swatch(LISTS[r.list]) + esc(r.list), fmt(r.votes)]), [1])));

    root.append(el(`<h3>${esc(t("all_seats"))}</h3>`));
    const c = chartDiv(); root.append(c);
    const won = D.candidates.filter((x) => x[5]);
    const byList = {};
    won.forEach((x) => (byList[x[1]] = byList[x[1]] || []).push(x));
    plot(c, Object.keys(byList).map((num) => {
      const rows = byList[num];
      return { type: "scatter", mode: "markers", name: nameOf(+num), x: rows.map((r) => r[4]), y: rows.map(() => +num),
        marker: { color: COLOR[num] || GREY, opacity: 0.7, size: rows.map((r) => 6 + Math.sqrt(r[4]) / 25), line: { width: 0 } },
        customdata: rows.map((r) => [r[3], r[0], r[2]]),
        hovertemplate: "%{customdata[0]}<br>" + t("col_votes") + ": %{x:,}<br>" + t("col_district") + ": %{customdata[1]}<br>" +
          t("col_pos_short") + ": %{customdata[2]}<extra>" + esc(nameOf(+num)) + "</extra>" };
    }), { xaxis: Object.assign(layout().xaxis, { type: "log", title: { text: t("col_votes") } }),
          yaxis: Object.assign(layout().yaxis, { title: { text: t("col_list_num") }, dtick: 1 }) });

    root.append(el(`<h2>${esc(t("biggest_losers"))}</h2>`));
    root.append(el(`<div class="medal"><h3>${esc(t("loser_header", { emoji: medal, text: g(bl.f, "biggest_loser") }))}</h3>` +
      md(g(bl.f, "lost_seat", { name: bl.name, votes: fmt(bl.votes) })) + `<p class="caption">${esc(t("no_congrats"))}</p></div>`));
    root.append(el(`<h3>${esc(t("other_losses"))}</h3>` + table([t("col_name"), t("col_vote_count"), t("col_list_lower"), t("col_district_lower")],
      W.top_losers.map((r) => [esc(r.name), fmt(r.votes), esc(r.list), r.district]), [1, 3])));
  }

  const SORTING = { 3: 0, 6: 1, 2: 2, 99: 3, 4: 4, 5: 5 };
  function seatsBlock(rows) {
    const sorted = rows.slice().sort((a, b) => (SORTING[a.num] ?? 9) - (SORTING[b.num] ?? 9));
    const grid = document.createElement("div"); grid.className = "grid2";
    const c = chartDiv("strip");
    const tbl = el(table([t("col_list"), t("col_list_num"), t("col_seats"), ...(rows[0] && "diff" in rows[0] ? [t("col_change")] : [])],
      sorted.map((r) => {
        const cells = [swatch(r.num) + esc(label(r)), r.num === 99 ? "2+3+6" : r.num, `<strong>${r.seats}</strong>`];
        if ("diff" in r) cells.push(r.diff > 0 ? `<span class="diff-up">+${r.diff}</span>` : r.diff < 0 ? `<span class="diff-down">${r.diff}</span>` : "=");
        return cells;
      }), [1, 2, 3]));
    grid.append(c, tbl);
    setTimeout(() => plot(c, sorted.map((r) => ({
      type: "bar", orientation: "h", x: [r.seats], y: [""], name: label(r), marker: { color: COLOR[r.num] || GREY },
      text: [String(r.seats)], textposition: "inside", insidetextanchor: "middle",
      hovertemplate: esc(label(r)) + ": %{x}<extra></extra>",
    })), { barmode: "stack", margin: { l: 10, r: 10, t: 6, b: 34 },
           xaxis: Object.assign(layout().xaxis, { range: [0, 460], dtick: 50 }),
           yaxis: Object.assign(layout().yaxis, { visible: false }),
           shapes: [{ type: "line", x0: 231, x1: 231, y0: -0.5, y1: 0.5, line: { color: cssVar("--ink"), dash: "dot", width: 1.5 } }] }), 0);
    return grid;
  }
  const label = (r) => (r.num === 99 ? t("sim_unified_opposition") : r.list);

  function viewSimulator(root) {
    root.append(el(`<h2>${esc(t("sim_results"))}</h2>`));
    root.append(seatsBlock(D.sims.base));
    root.append(el(`<h3>${esc(t("sim_what_if"))}</h3>`));
    const opts = [3, 2, 5].map((n) => ["below_" + n, t("sim_below_threshold", { name: nameOf(n) })]);
    opts.push(["unified", t("sim_unified_list")]);
    const ctl = el(`<div class="controls"><label class="field" for="sim">${esc(t("sim_select"))}<select id="sim">` +
      opts.map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("") + "</select></label></div>");
    root.append(ctl);
    const out = document.createElement("div"); root.append(out);
    const show = (k) => {
      out.innerHTML = "";
      if (k === "unified") out.append(el(`<h3>${esc(t("sim_unified_header"))}</h3>`));
      out.append(seatsBlock(D.sims[k]));
      if (k === "unified") out.append(el(`<div class="note">${md(t("sim_unified_note"))}</div>`));
    };
    ctl.querySelector("select").addEventListener("change", (e) => show(e.target.value));
    show(opts[0][0]);
  }

  function viewEntropy(root) {
    root.append(el(`<img class="formula" src="entropy_formula.svg" alt="H = −Σ p log p">` + md(t("entropy_desc"))));
    const E = D.entropy;
    const grid = document.createElement("div"); grid.className = "grid2"; root.append(grid);
    [["entropy_low", E[0]], ["entropy_high", E[E.length - 1]]].forEach(([k, row]) => {
      const col = el(`<h3>${esc(t("entropy_subheader", { text: t(k), list: row.list, district: row.district })).replace("\n", "<br>")}</h3>`);
      const c = chartDiv("small"); col.append(c); grid.append(col);
      setTimeout(() => listBar(c, row.district, row.list_num), 0);
    });
    root.append(el(`<h3>${esc(t("entropy_all"))}</h3>`));
    const c = chartDiv(); root.append(c);
    const byList = {};
    E.forEach((r) => (byList[r.list_num] = byList[r.list_num] || []).push(r));
    plot(c, Object.keys(byList).map((num) => {
      const rows = byList[num];
      return { type: "scatter", mode: "markers", name: nameOf(+num), x: rows.map((r) => r.entropy), y: rows.map(() => +num),
        marker: { color: COLOR[num] || GREY, opacity: 0.7, size: rows.map((r) => 5 + Math.sqrt(r.votes) / 40), line: { width: 0 } },
        customdata: rows.map((r) => [r.district, r.leader, r.votes]),
        hovertemplate: t("col_district") + " %{customdata[0]}<br>" + t("col_entropy") + ": %{x:.2f}<br>" + t("col_leader") +
          ": %{customdata[1]}<br>" + t("col_votes") + ": %{customdata[2]:,}<extra>" + esc(nameOf(+num)) + "</extra>" };
    }), { xaxis: Object.assign(layout().xaxis, { title: { text: t("col_entropy") } }),
          yaxis: Object.assign(layout().yaxis, { title: { text: t("col_list_num") }, dtick: 1 }) });

    const districts = [...new Set(E.map((r) => r.district))].sort((a, b) => a - b);
    const lists = D.lists.filter((l) => COLOR[l.num]);
    const ctl = el(`<div class="controls">
      <label class="field" for="ent-d">${esc(t("select_district"))}<select id="ent-d">${districts.map((d) => `<option>${d}</option>`).join("")}</select></label>
      <label class="field" for="ent-l">${esc(t("select_list"))}<select id="ent-l">${lists.map((l) => `<option value="${l.num}">${esc(l.name)}</option>`).join("")}</select></label>
    </div>`);
    root.append(ctl);
    const bc = chartDiv("small"); root.append(bc);
    const draw = () => listBar(bc, +ctl.querySelector("#ent-d").value, +ctl.querySelector("#ent-l").value);
    ctl.querySelectorAll("select").forEach((s) => s.addEventListener("change", draw));
    draw();
  }

  const nameOf = (num) => (D.lists.find((l) => l.num === num) || {}).name || String(num);
  const RENDER = { rejected: viewRejected, winners: viewWinners, simulator: viewSimulator, entropy: viewEntropy };

  // ---------------------------------------------------------------- shell
  function show(view) {
    if (!RENDER[view]) view = VIEWS[0];
    document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.view === view));
    const main = document.getElementById("main");
    main.innerHTML = "";
    RENDER[view](main);
  }

  function shell() {
    document.documentElement.lang = LANG;
    document.title = t("page_title");
    document.getElementById("page-header").textContent = t("page_header");
    document.getElementById("dek").textContent = t("dek");
    document.querySelector("[data-i18n-html=eyebrow]").textContent = t("eyebrow");
    const sw = document.getElementById("lang-switch");
    const other = LANG === "pl" ? "en" : "pl";
    sw.href = `?lang=${other}${location.hash}`;
    sw.textContent = t("lang_toggle");
    const tabs = document.getElementById("tabs");
    tabs.setAttribute("aria-label", t("tab_list"));
    VIEWS.forEach((v) => {
      const b = document.createElement("button");
      b.type = "button"; b.role = "tab"; b.dataset.view = v; b.textContent = t(VIEW_KEYS[v]);
      b.addEventListener("click", () => { history.replaceState(null, "", "#" + v); show(v); });
      tabs.append(b);
    });
    document.getElementById("cloud-caption").textContent = t("wordcloud_caption", { count: fmt(D.candidate_count) });
    document.getElementById("footer").innerHTML =
      `<span>© 2026 Jan Czechowski · <a href="https://janczechowski.com">janczechowski.com</a></span>` +
      `<span><a href="https://github.com/przecze/wybory">${esc(t("footer_code"))}</a></span>` +
      `<span>${esc(t("footer_source"))}: <a href="https://sejmsenat2023.pkw.gov.pl/sejmsenat2023/pl/dane_w_arkuszach">Państwowa Komisja Wyborcza</a></span>`;
    window.addEventListener("hashchange", () => show(location.hash.slice(1)));
    show(location.hash.slice(1));
  }

  Promise.all([fetch("i18n.json").then((r) => r.json()), fetch("data.json").then((r) => r.json())]).then(([i, d]) => {
    I18N = i; D = d;
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    D.lists.forEach((l) => {  // Konfederacja's black would vanish on a dark page
      LISTS[l.name] = l.num;
      if (l.color) COLOR[l.num] = dark && l.color === "#000000" ? "#c9cbd3" : l.color;
    });
    COLOR[99] = "#808000";
    shell();
  }).catch((e) => {
    document.getElementById("main").innerHTML = "<p>Could not load the data (" + esc(e.message) + ").</p>";
  });
})();
