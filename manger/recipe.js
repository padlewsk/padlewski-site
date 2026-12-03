// Shared by every recipe page (each one loads it with <script src="../recipe.js" defer>; its look is in ../style.css).
// Adds a bar with a link back to the home page and a print button, the page's type, cuisine and source
// chips, read from its <meta name="recipe:course">, "recipe:cuisine" and "recipe:source" tags, and loads fast.js.
(function () {
  function tags(name) {
    var m = document.querySelector('meta[name="recipe:' + name + '"]');
    return m ? m.content.split(",").map(function (s) { return s.trim(); }).filter(Boolean) : [];
  }

  // Recipes ask to print on landscape A4 (their tables are wide); browsers that ignore this print
  // portrait, which the print layout in style.css also fits. The home page keeps the printer's default.
  var page = document.createElement("style");
  page.textContent = "@page { size: A4 landscape; margin: 10mm; }";
  document.head.appendChild(page);

  var h1 = document.querySelector("h1");
  // Opened from disk (file://), a folder link does not open its index.html by itself.
  var home = location.protocol === "file:" ? "../index.html" : "../";

  var bar = document.createElement("div");
  bar.className = "rx-bar";
  var back = document.createElement("a");
  back.className = "rx-back";
  back.href = home;
  back.textContent = "← Toutes les recettes";
  var print = document.createElement("button");
  print.type = "button";
  print.className = "rx-print";
  print.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 ' +
    '2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/></svg>Imprimer';
  print.addEventListener("click", function () { window.print(); });
  bar.appendChild(back);
  bar.appendChild(print);
  document.body.insertBefore(bar, h1 || document.body.firstChild);

  var row = document.createElement("div");
  row.className = "rx-tags";
  function chip(kind, value) {
    var a = document.createElement("a");
    a.className = "rx-tag rx-" + kind;
    a.href = home + "?" + kind + "=" + encodeURIComponent(value);
    if (kind === "cuisine") { // its round flag, ../flags/<cuisine>.svg, if there is one
      var slug = value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      var img = document.createElement("img");
      img.className = "flag";
      img.alt = "";
      img.src = "../flags/" + slug + ".svg";
      img.onerror = function () { img.remove(); };
      a.appendChild(img);
    }
    a.appendChild(document.createTextNode(value));
    row.appendChild(a);
  }
  tags("course").forEach(function (v) { chip("course", v); });
  tags("cuisine").forEach(function (v) { chip("cuisine", v); });
  tags("source").forEach(function (v) { chip("source", v); });
  var after = document.querySelector(".meta") || h1;
  if (row.firstChild && after) after.parentNode.insertBefore(row, after.nextSibling);

  // The top of the page (bar, title, times, tags, servings) goes in a grey band, like the home page.
  var hero = document.createElement("header");
  hero.className = "rx-hero";
  document.body.insertBefore(hero, bar);
  [bar, h1, document.querySelector(".meta"), row.firstChild ? row : null, document.querySelector(".controls")]
    .forEach(function (el) { if (el) hero.appendChild(el); });

  // Second view of the recipe, "Étapes": an ingredient list and numbered steps, chosen with the
  // Tableau / Étapes switch below (Étapes by default on phones, the table on larger screens; the
  // table is always what prints). Read from
  // the table, so every recipe gets it:
  // its columns are in time order, each step cell covers the ingredient rows it uses, and a full-width
  // row in the middle ("Pendant ce temps…") starts a new group of steps.
  var table = document.querySelector(".card table");
  if (table) {
    var grid = [], cells = [], ncols = 0;
    [].forEach.call(table.rows, function (tr, r) {
      grid[r] = grid[r] || [];
      var c = 0;
      [].forEach.call(tr.cells, function (td) {
        while (grid[r][c]) c++;
        var cell = { td: td, r0: r, r1: r + td.rowSpan - 1, c0: c, c1: c + td.colSpan - 1 };
        for (var i = cell.r0; i <= cell.r1; i++) {
          grid[i] = grid[i] || [];
          for (var j = cell.c0; j <= cell.c1; j++) grid[i][j] = cell;
        }
        cells.push(cell);
        c = cell.c1 + 1;
        ncols = Math.max(ncols, c);
      });
    });

    var ings = {}, clones = [];
    cells.forEach(function (cell) {
      var ing = cell.c0 === 0 && cell.td.querySelector(".ing");
      if (ing) ings[cell.r0] = { q: ing.querySelector(".q"), label: ing.lastElementChild };
    });
    // a copy of an ingredient whose amount and name follow the servings stepper
    function copy(r) {
      var span = document.createElement("span");
      span.className = "rx-ing";
      var q = document.createElement("span");
      q.className = "q";
      var name = document.createElement("span");
      span.appendChild(q);
      span.appendChild(name);
      clones.push({ r: r, q: q, name: name });
      return span;
    }
    function sync() {
      clones.forEach(function (k) {
        k.q.textContent = ings[k.r].q ? ings[k.r].q.textContent : "";
        k.name.textContent = ings[k.r].label.textContent;
      });
    }

    // groups of rows, split by full-width rows; full-width rows before any ingredient are first steps
    var groups = [], intro = [], current = null;
    for (var r = 0; r < grid.length; r++) {
      var first = grid[r][0];
      if (first && first.td.classList.contains("full") && first.r0 === r) {
        if (!groups.length && !current) intro.push(first.td);
        else { current = { note: first.td, r0: r + 1, r1: r + 1, ops: [] }; groups.push(current); }
      } else if (ings[r]) {
        if (!current) { current = { note: null, r0: r, r1: r, ops: [] }; groups.push(current); }
        current.r1 = r;
      }
    }
    var spanning = [];
    cells.forEach(function (cell) {
      if (!cell.td.classList.contains("op") || cell.c0 === 0 || !cell.td.textContent.trim()) return;
      var g = groups.filter(function (g) { return cell.r0 >= g.r0 && cell.r1 <= g.r1; })[0];
      (g ? g.ops : spanning).push(cell);
    });
    function byColumn(a, b) { return a.c0 - b.c0 || a.r0 - b.r0; }

    var view = document.createElement("section");
    view.className = "rx-steps";
    var h = document.createElement("h2");
    h.textContent = "Ingrédients";
    var list = document.createElement("ul");
    list.className = "rx-ings";
    Object.keys(ings).forEach(function (r) {
      var li = document.createElement("li");
      li.appendChild(copy(+r));
      list.appendChild(li);
    });
    var h2 = document.createElement("h2");
    h2.textContent = "Étapes";
    var steps = document.createElement("ol");
    steps.className = "rx-step-list";
    var used = {};
    // the table breaks lines to fit narrow cells; here a single break is a space, a double one a new paragraph
    function prose(html) {
      return html.replace(/(<br\s*\/?>\s*){2,}/gi, "\u0000").replace(/<br\s*\/?>/gi, " ")
        .replace(/\u00ad|&shy;/g, "")
        .replace(/\u0000\s*(\S)/g, function (m, c) { return "<br><br>" + c.toUpperCase(); });
    }
    function step(html, cell) {
      var li = document.createElement("li");
      var text = document.createElement("div");
      text.className = "rx-text";
      text.innerHTML = prose(html);
      li.appendChild(text);
      if (cell) {
        var uses = document.createElement("div");
        uses.className = "rx-uses";
        // the first column is preparation (chop, rinse…): it shows its ingredients but they still count
        // as new when they go into the pan in a later column
        var prep = cell.c0 === 1;
        for (var r = cell.r0; r <= cell.r1; r++) {
          if (ings[r] && (prep || !used[r])) { if (!prep) used[r] = true; uses.appendChild(copy(r)); }
        }
        if (uses.firstChild) li.appendChild(uses);
      }
      steps.appendChild(li);
    }
    intro.forEach(function (td) { step(td.innerHTML); });
    groups.forEach(function (g) {
      if (g.note) {
        var li = document.createElement("li");
        li.className = "rx-note";
        li.innerHTML = prose(g.note.innerHTML);
        steps.appendChild(li);
      }
      g.ops.sort(byColumn).forEach(function (cell) { step(cell.td.innerHTML, cell); });
    });
    spanning.sort(byColumn).forEach(function (cell) { step(cell.td.innerHTML, cell); });

    view.appendChild(h);
    view.appendChild(list);
    view.appendChild(h2);
    view.appendChild(steps);
    var card = table.closest(".card");
    card.parentNode.insertBefore(view, card.nextSibling);
    sync();
    new MutationObserver(sync).observe(table, { subtree: true, childList: true, characterData: true });

    // While cooking: a tap ticks off an ingredient (got it out) or a step (done). Kept for this tab only,
    // so the recipe starts fresh next time; "Tout décocher" clears it.
    var DONE = "manger-done:" + location.pathname, ticks = {};
    var marks = [].slice.call(list.children).concat([].slice.call(steps.querySelectorAll("li:not(.rx-note)")));
    var reset = document.createElement("button");
    reset.type = "button";
    reset.className = "rx-reset";
    reset.textContent = "Tout décocher";
    h2.appendChild(reset);
    function tick(save) {
      var any = false;
      marks.forEach(function (li, i) { var on = !!ticks[i]; li.classList.toggle("rx-done", on); li.setAttribute("aria-checked", String(on)); any = any || on; });
      reset.hidden = !any;
      if (save) { try { sessionStorage.setItem(DONE, JSON.stringify(ticks)); } catch (e) {} }
    }
    marks.forEach(function (li, i) {
      li.setAttribute("role", "checkbox");
      li.tabIndex = 0;
      li.addEventListener("click", function () {
        if (window.getSelection && String(window.getSelection())) return; // selecting text, not ticking
        ticks[i] = !ticks[i];
        tick(true);
      });
      li.addEventListener("keydown", function (e) {
        if (e.key === " " || e.key === "Enter") { e.preventDefault(); li.click(); }
      });
    });
    reset.addEventListener("click", function () { ticks = {}; tick(true); });
    try { ticks = JSON.parse(sessionStorage.getItem(DONE)) || {}; } catch (e) {}
    tick(false);

    // The Tableau / Étapes switch, next to the servings; the choice is remembered on this device.
    var KEY = "manger-view", views = [["table", "Tableau"], ["steps", "Étapes"]];
    var root = document.documentElement, saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) {}
    var toggle = document.createElement("div");
    toggle.className = "rx-mode";
    toggle.setAttribute("role", "group");
    toggle.setAttribute("aria-label", "Affichage de la recette");
    function show(view, remember) {
      root.setAttribute("data-view", view);
      [].forEach.call(toggle.children, function (b) { b.setAttribute("aria-pressed", String(b.value === view)); });
      if (remember) { try { localStorage.setItem(KEY, view); } catch (e) {} }
    }
    views.forEach(function (v) {
      var b = document.createElement("button");
      b.type = "button";
      b.value = v[0];
      b.textContent = v[1];
      b.addEventListener("click", function () { show(v[0], true); });
      toggle.appendChild(b);
    });
    // default: Étapes on phones, Tableau on larger screens; a choice made on this device wins
    var phone = window.matchMedia && matchMedia("(max-width: 700px)").matches;
    show(saved === "steps" || saved === "table" ? saved : phone ? "steps" : "table", false);
    var controls = document.querySelector(".controls");
    var right = document.createElement("div");
    right.className = "rx-right";
    right.appendChild(toggle);
    if (controls) {
      var tools = document.createElement("div");
      tools.className = "rx-tools";
      controls.parentNode.insertBefore(tools, controls);
      tools.appendChild(controls);
      tools.appendChild(right);
    } else {
      card.parentNode.insertBefore(right, card);
    }

    // On phones and tablets, a switch keeps the screen on while the recipe is open (it would otherwise
    // go dark between two steps, hands covered in flour). Remembered on this device.
    if ("wakeLock" in navigator && window.matchMedia && matchMedia("(pointer: coarse)").matches) {
      var AWAKE = "manger-awake", lock = null, want = false;
      var awake = document.createElement("button");
      awake.type = "button";
      awake.className = "rx-awake";
      awake.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
        'aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>Écran allumé';
      var hold = function () {
        if (!want || lock || document.visibilityState !== "visible") return;
        navigator.wakeLock.request("screen").then(function (l) {
          lock = l;
          l.addEventListener("release", function () { lock = null; });
        }).catch(function () {});
      };
      var setAwake = function (on, remember) {
        want = on;
        awake.setAttribute("aria-pressed", String(on));
        if (on) hold(); else if (lock) lock.release();
        if (remember) { try { localStorage.setItem(AWAKE, on ? "1" : ""); } catch (e) {} }
      };
      awake.addEventListener("click", function () { setAwake(!want, true); });
      document.addEventListener("visibilitychange", hold); // the lock ends when the page is hidden
      right.insertBefore(awake, toggle);
      var was = false;
      try { was = localStorage.getItem(AWAKE) === "1"; } catch (e) {}
      setAwake(was, false);
    }
  }

  // The original, when the recipe was handwritten (or annotated by hand): <meta name="recipe:original"
  // content="original-1.jpg, original-2.jpg"> lists its scans, kept next to the page. A link under the
  // recipe opens them full screen; each page opens on its own for zooming.
  var scans = tags("original");
  if (scans.length) {
    var see = document.createElement("button");
    see.type = "button";
    see.className = "rx-original";
    see.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/>' +
      '<path d="M14 3v5h5"/><path d="M9 13c1-1 2 1 3 0s2 1 3 0M9 17h4"/></svg>Voir la recette originale' +
      (scans.length > 1 ? ' <span class="rx-pages">' + scans.length + " pages</span>" : "");
    var viewer = document.createElement("dialog");
    viewer.className = "rx-viewer";
    viewer.setAttribute("aria-label", "Recette originale");
    var head = document.createElement("div");
    head.className = "rx-viewer-top";
    var cap = document.createElement("span");
    cap.textContent = (h1 ? h1.textContent + " · " : "") + "l’original";
    var close = document.createElement("button");
    close.type = "button";
    close.textContent = "Fermer";
    head.appendChild(cap);
    head.appendChild(close);
    viewer.appendChild(head);
    scans.forEach(function (src, i) {
      var a = document.createElement("a");
      a.href = src;
      a.target = "_blank";
      var img = document.createElement("img");
      img.alt = "Page " + (i + 1) + " de la recette originale";
      img.loading = "lazy";
      a.appendChild(img);
      viewer.appendChild(a);
    });
    see.addEventListener("click", function () {
      [].forEach.call(viewer.querySelectorAll("img"), function (img, i) { if (!img.src) img.src = scans[i]; });
      if (viewer.showModal) viewer.showModal(); else window.open(scans[0]);
    });
    close.addEventListener("click", function () { viewer.close(); });
    viewer.addEventListener("click", function (e) { if (e.target === viewer) viewer.close(); }); // outside the pages
    var under = document.querySelector(".footer");
    var last = document.querySelector(".rx-steps") || document.querySelector(".card");
    if (under) under.parentNode.insertBefore(see, under);
    else if (last) last.parentNode.insertBefore(see, last.nextSibling);
    else document.body.appendChild(see);
    document.body.appendChild(viewer);
  }

  // Mode expert (Stephan's idea): cooking times against the temperature of the water, by the Arrhenius
  // law. A recipe opts in with <script type="application/json" class="rx-thermo">{"ref": 95, "items":
  // [{"name": "Viande", "min": 105, "ea": 78}, …]}</script>: the temperature the recipe cooks at ("ref",
  // °C), and for each ingredient its total cooking time there (minutes) and its activation energy (kJ/mol).
  // The rate goes as exp(−Ea/RT), so the time at T is t₀·exp(Ea/R·(1/T − 1/T₀)). The ingredients go in one
  // after the other so that they are done together. Water boils below 100 °C up in the mountains: the
  // altitude gives the air pressure (standard atmosphere) and the pressure the boiling point
  // (Clausius–Clapeyron); a pressure cooker adds about 1 bar. Shown under the recipe, on or off for every
  // recipe, with the altitude, remembered on this device; not printed.
  var thermo = null;
  try { thermo = JSON.parse(document.querySelector("script.rx-thermo").textContent); } catch (e) {}
  if (thermo && thermo.items && thermo.items.length) {
    var EXPERT = "manger-expert", ALT = "manger-altitude", R = 8.314, K = 273.15, T0 = thermo.ref;
    var pressure = function (h) { return 101325 * Math.pow(1 - 2.25577e-5 * h, 5.25588); }; // Pa, at h metres
    var boiling = function (P) { return 1 / (1 / 373.15 - R * Math.log(P / 101325) / 40660) - K; }; // °C; L = 40,66 kJ/mol
    var round1 = function (x) { return Math.round(x * 10) / 10; };
    var celsius = function (x) { return String(round1(x)).replace(".", ",") + "\u00a0°C"; };
    var items = thermo.items.map(function (it) { return { name: it.name, min: it.min, ea: it.ea }; });
    var minutes = function (m) {
      if (m < 1) return "< 1 min";
      m = Math.round(m);
      if (m < 60) return m + " min";
      return Math.floor(m / 60) + " h" + (m % 60 ? " " + String(m % 60).padStart(2, "0") : "");
    };
    var timeAt = function (it, T) { return it.min * Math.exp(it.ea * 1000 / R * (1 / (T + K) - 1 / (T0 + K))); };

    var xbtn = document.createElement("button");
    xbtn.type = "button";
    xbtn.className = "rx-original rx-expert-toggle";
    xbtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true"><path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z"/>' +
      '<path d="M12 9v8"/></svg>Mode expert<span class="rx-pages">temps de cuisson selon la température</span>';
    var panel = document.createElement("section");
    panel.className = "rx-expert";
    panel.id = "rx-expert";
    xbtn.setAttribute("aria-controls", panel.id);
    var several = items.length > 1;
    panel.innerHTML =
      '<h2>Temps de cuisson selon la température</h2>' +
      '<p class="rx-x-lead">Loi d’Arrhenius&nbsp;: la vitesse de cuisson suit exp(−E<sub>a</sub>/RT), où E<sub>a</sub> est ' +
      'l’énergie d’activation de chaque ingrédient. Pour les protéines, 10&nbsp;°C de plus divisent le temps par 2 environ.</p>' +
      '<div class="rx-x-alt"><label for="rx-x-h">Altitude</label><input id="rx-x-h" class="rx-x-ea" type="number" ' +
      'inputmode="numeric" min="0" max="5000" step="10"> m <span class="rx-x-air"></span></div>' +
      '<div class="rx-x-temp"><label for="rx-x-t">Température de l’eau</label>' +
      '<input id="rx-x-t" type="range" min="80" max="125" step="0.1"><output for="rx-x-t" class="rx-x-deg"></output></div>' +
      '<div class="rx-x-presets"></div>' +
      '<p class="rx-x-warn" hidden></p>' +
      '<div class="rx-x-scroll"><table><thead><tr><th>Ingrédient</th><th class="num">E<sub>a</sub> (kJ/mol)</th>' +
      '<th class="num">à ' + T0 + '&nbsp;°C</th><th class="num rx-x-now"></th>' + (several ? '<th class="num">Mettre</th>' : "") +
      '</tr></thead><tbody></tbody>' + (several ? '<tfoot><tr><td>Total</td><td></td><td class="num"></td>' +
      '<td class="num rx-x-new"></td><td></td></tr></tfoot>' : "") + '</table></div>' +
      '<div class="rx-x-notes"><p>t(T) = t<sub>0</sub> · exp[E<sub>a</sub>/R · (1/T − 1/T<sub>0</sub>)], ' +
      'avec R = 8,314&nbsp;J/(mol·K) et T en kelvins. E<sub>a</sub> ≈ 78&nbsp;kJ/mol pour la viande et les œufs ' +
      '(«&nbsp;+10&nbsp;°C, temps ÷&nbsp;2&nbsp;», la règle de Stephan)&nbsp;; ≈ 100&nbsp;kJ/mol pour le ramollissement ' +
      'des légumes (80 à 115&nbsp;kJ/mol mesurés sur les pommes de terre, les carottes, les navets). Modifiables.</p>' +
      '<p>En altitude, la pression baisse et l’eau bout plus tôt&nbsp;: vers 94&nbsp;°C à 1&nbsp;800&nbsp;m. ' +
      'Un œuf à la coque de 4&nbsp;min en plaine y demande environ 5&nbsp;min (relevé de Stephan).</p>' +
      '<p>Seule la chimie est comptée&nbsp;: dans un gros morceau, la chaleur met du temps à atteindre le cœur, et ce ' +
      'temps-là raccourcit beaucoup moins. Les vrais temps, à la cocotte-minute surtout, sont plus longs&nbsp;: ' +
      'prenez ceux-ci comme un minimum et vérifiez la cuisson.</p></div>';

    var range = panel.querySelector("#rx-x-t"), deg = panel.querySelector(".rx-x-deg");
    var warn = panel.querySelector(".rx-x-warn"), now = panel.querySelector(".rx-x-now");
    var rows = panel.querySelector("tbody"), foot = panel.querySelector("tfoot");
    var altIn = panel.querySelector("#rx-x-h"), air = panel.querySelector(".rx-x-air");
    var box = panel.querySelector(".rx-x-presets"), presets = [], pbtns = [], boil = 100, cooker = 120;
    var h = 0;
    try { h = Math.max(0, parseFloat(localStorage.getItem(ALT)) || 0); } catch (e) {}
    altIn.value = h;
    function place(remember) { // the altitude sets the boiling point and the pressure cooker's temperature
      var P = pressure(h);
      boil = round1(boiling(P));
      cooker = round1(boiling(P + 100000));
      air.textContent = "· " + String(Math.round(P / 1000) / 100).replace(".", ",") + " bar, l’eau bout à " + celsius(boil);
      presets = [[T0, "Recette"], [boil, "Ébullition"], [cooker, "Cocotte-minute"]].filter(function (p, i, all) {
        return all.findIndex(function (q) { return q[0] === p[0]; }) === i;
      });
      box.textContent = "";
      pbtns = presets.map(function (p) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "chip";
        b.innerHTML = p[1] + ' <span class="n">' + celsius(p[0]) + "</span>";
        b.addEventListener("click", function () { range.value = p[0]; update(); });
        box.appendChild(b);
        return b;
      });
      if (remember) { try { localStorage.setItem(ALT, String(h)); } catch (e) {} }
    }
    altIn.addEventListener("input", function () {
      var v = parseFloat(altIn.value);
      if (!(v >= 0 && v <= 9000)) return;
      var now0 = round1(+range.value), wasCooker = now0 === cooker, wasBoil = now0 === boil;
      h = v;
      place(true);
      if (wasCooker) range.value = cooker; else if (wasBoil) range.value = boil; // follow the preset
      update();
    });
    place(false);
    var cells = items.map(function (it) {
      var tr = document.createElement("tr");
      tr.innerHTML = "<td></td><td class=\"num\"><input class=\"rx-x-ea\" type=\"number\" inputmode=\"numeric\" " +
        "min=\"10\" max=\"400\" step=\"1\"></td><td class=\"num\"></td><td class=\"num rx-x-new\"></td>" + (several ? "<td class=\"num\"></td>" : "");
      tr.children[0].textContent = it.name;
      var ea = tr.querySelector("input");
      ea.value = it.ea;
      ea.setAttribute("aria-label", "Énergie d’activation, " + it.name + ", en kJ/mol");
      ea.addEventListener("input", function () { var v = parseFloat(ea.value); if (v > 0) { it.ea = v; update(); } });
      tr.children[2].textContent = minutes(it.min);
      rows.appendChild(tr);
      return tr;
    });
    function update() {
      var T = round1(+range.value);
      deg.textContent = celsius(T);
      now.textContent = "à " + celsius(T);
      warn.hidden = T <= boil;
      warn.textContent = "Au-dessus de " + celsius(boil) + (h > 0 ? " (l’ébullition à " + h + " m)" : "") +
        ", il faut une cocotte-minute.";
      pbtns.forEach(function (b, i) { b.setAttribute("aria-pressed", String(round1(presets[i][0]) === T)); });
      var times = items.map(function (it) { return timeAt(it, T); });
      var total = Math.max.apply(null, times);
      items.forEach(function (it, i) {
        cells[i].children[3].textContent = minutes(times[i]);
        if (several) {
          var wait = Math.round(total) - Math.round(times[i]);
          cells[i].children[4].textContent = wait < 1 ? "au début" : "après " + minutes(wait);
        }
      });
      if (foot) {
        foot.querySelectorAll("td")[2].textContent = minutes(Math.max.apply(null, items.map(function (it) { return it.min; })));
        foot.querySelectorAll("td")[3].textContent = minutes(total);
      }
    }
    range.value = cooker;
    range.addEventListener("input", update);
    update();

    var setExpert = function (on, remember) {
      panel.hidden = !on;
      xbtn.setAttribute("aria-expanded", String(on));
      if (remember) { try { localStorage.setItem(EXPERT, on ? "1" : ""); } catch (e) {} }
    };
    xbtn.addEventListener("click", function () { setExpert(panel.hidden, true); });
    var expertOn = false;
    try { expertOn = localStorage.getItem(EXPERT) === "1"; } catch (e) {}
    setExpert(expertOn, false);
    var below = document.querySelector(".footer");
    var above = document.querySelector(".rx-steps") || document.querySelector(".card");
    if (below) { below.parentNode.insertBefore(xbtn, below); below.parentNode.insertBefore(panel, below); }
    else if (above) { above.parentNode.insertBefore(panel, above.nextSibling); above.parentNode.insertBefore(xbtn, panel); }
  }

  // For printing on a portrait page in Safari, which ignores the landscape request above: everything
  // but the chef's tips goes in one block that style.css turns a quarter turn. Invisible on screen.
  // Only Safari: Chrome and Firefox print landscape as asked.
  if (/^((?!chrome|chromium|crios|fxios|android|edg).)*safari/i.test(navigator.userAgent)) {
    document.documentElement.classList.add("rx-rotate");
  }
  var sheet = document.createElement("div");
  sheet.className = "rx-sheet";
  var first = document.createElement("div");
  first.className = "rx-page";
  first.appendChild(sheet);
  var kids = [].slice.call(document.body.children).filter(function (el) {
    return el.tagName !== "SCRIPT" && el.tagName !== "DIALOG" && !el.classList.contains("chef");
  });
  document.body.insertBefore(first, kids[0] || null);
  kids.forEach(function (el) { sheet.appendChild(el); });


  // Instant page loads and the offline cache, shared with the home page.
  var fast = document.createElement("script");
  fast.src = "../fast.js";
  document.body.appendChild(fast);
})();
