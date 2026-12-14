  // ===== render: sidebar (the nav), collapsed rail, main header =====
  // Fragment concatenated into the IIFE opened in shell.js — see that file for
  // the module map. Not standalone-valid; parse the assembled shell.js.
  function renderSidebar() {
    renderSideTabs();
    if (sideMode === "test-plan") {
      renderTestPlanTabPanel();
      return;
    }
    renderGuideTabPanel();
  }

  function renderSideTabs() {
    if (!els.guideTab || !els.testPlanTab) return;
    var guideActive = sideMode === "guide";
    els.guideTab.classList.toggle("active", guideActive);
    els.testPlanTab.classList.toggle("active", !guideActive);
    els.guideTab.setAttribute("aria-selected", guideActive ? "true" : "false");
    els.testPlanTab.setAttribute("aria-selected", guideActive ? "false" : "true");
  }

  function renderTestPlanTabPanel() {
    els.sideProg.textContent = "";
    setTip(els.sideProg, "");
    els.sideScroll.innerHTML = renderTestPlanMarkdown(testPlan);
    setupCopyButtons(els.sideScroll);
  }

  function renderGuideTabPanel() {
    var total = totalFiles();
    var reviewable = reviewableTotal();
    els.sideProg.textContent = reviewable ? reviewedTotal() + "/" + reviewable : "";
    setTip(els.sideProg, reviewable ? reviewedTotal() + " of " + reviewable + " reviewable files are viewed" : "");

    var hiddenNotice = notShown ? '<div class="side-note">' + notShown + (notShown === 1 ? " thread is" : " threads are") + ' on files outside this diff.</div>' : "";
    if (!groups.length) {
      var reason = guideStatus === "invalid" || guideStatus === "newer"
        ? "The diff guide could not be read: " + esc(guideMessage)
        : "No diff guide yet.<br>Ask the LLM to prepare the review, then it appears here.";
      els.sideScroll.innerHTML = hiddenNotice + '<div class="side-empty">' + reason + '</div>';
      return;
    }

    var newFiles = newFilePaths();
    var h = diffSummary.trim()
      ? '<div class="diff-summary">' + renderSummaryMarkdown(diffSummary.trim()) + '</div>'
      : "";
    h += '<button class="nav-item ' + (view === "full" ? "active" : "") + '" data-view="full"'
      + ' data-tip="' + esc("Show every file in the diff" + hotkeyHint("F")) + '">'
      + '<svg class="ic" viewBox="0 0 16 16" fill="none"><path d="M2 4h12M2 8h12M2 12h8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>'
      + '<span class="lbl">Full diff</span><span class="rt">' + total + ' files</span></button>';
    if (newFiles.length) {
      h += '<button class="nav-item newfiles ' + (view === "new" ? "active" : "") + '" data-view="new"'
        + ' data-tip="' + esc("Files in the diff that no guide group covers yet:\n" + newFiles.join("\n")) + '">'
        + '<svg class="ic" viewBox="0 0 16 16" fill="none"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
        + '<span class="lbl">New files not in guide</span>'
        + '<span class="rt">' + newFiles.length + ' files</span></button>';
    }
    h += '<div class="side-sep"></div>';

    h += hiddenNotice;
    groups.forEach(function (g) {
      var gfiles = g.files || [];
      var rev = gfiles.filter(reviewedLive).length;
      var done = gfiles.length > 0 && rev === gfiles.length;
      var active = view === "g" + g.n;
      var collapsed = collapsedGroups[g.n] === true;
      h += '<div class="grp-block ' + (active ? "active" : "") + '" data-group-block="g' + g.n + '">'
        + '<button class="grp-head" data-group-head="' + g.n + '" aria-expanded="' + (!collapsed) + '"'
        + ' data-tip="' + esc("Show or hide group " + g.n + "'s files. Click its summary or a file to open the group" + (g.n <= 9 ? hotkeyHint(g.n) : "") + ".") + '">'
        + '<svg class="grp-chevron" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 4l4 4-4 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        + '<span class="kindmark" style="background:' + kindColor(g.kind) + '"' + (g.kind ? ' data-tip="' + esc("Kind of change: " + g.kind) + '"' : "") + '></span>'
        + '<span class="grp-min">'
        + '<span class="grp-ticket">' + pad(g.n) + (g.ticket ? " · " + esc(g.ticket) : "") + '</span>'
        + '<span class="grp-name">' + esc(g.name) + '</span>'
        + '</span>'
        + '<span class="grp-frac" data-tip="' + esc(done ? "Every file in this group is marked Viewed" : rev + " of " + gfiles.length + " files in this group are marked Viewed") + '">'
        + (done ? "✓" : rev + "/" + gfiles.length) + '</span>'
        + '</button>';
      h += '<div class="grp-body ' + (collapsed ? "collapsed" : "") + '">';
      h += '<div class="grp-body-inner">';
      if (g.orient) h += '<div class="grp-orient">' + esc(g.orient) + '</div>';
      h += '<div class="files">';
      gfiles.forEach(function (f) {
        h += '<button class="fitem ' + (reviewedLive(f) ? "viewed" : "") + '" data-view="g' + g.n + '" data-file="' + esc(f.path) + '">'
          + '<span class="fchk" data-tip="' + esc(fileStateTip(f)) + '">' + checkSvg(f) + '</span>'
          + '<span class="fmid">'
          + '<span class="fname" data-tip="' + esc(f.path) + '">' + esc(baseName(f.path)) + '</span>'
          + (f.openThreads ? '<span class="fbadge" data-tip="' + esc(f.openThreads + " open review thread(s)") + '">' + f.openThreads + '</span>' : "")
          + (f.prThreads ? '<span class="fbadge pr" data-tip="' + esc(f.prThreads + " PR thread(s)") + '">' + f.prThreads + '</span>' : "")
          + (f.tag ? '<span class="ftag" data-tip="' + esc(f.tag) + '" data-tip-trunc>' + esc(f.tag) + '</span>' : "")
          + '</span>'
          + '</button>';
      });
      h += '</div></div></div></div>';
    });
    els.sideScroll.innerHTML = h;
    Array.prototype.forEach.call(els.sideScroll.querySelectorAll("[data-group-head]"), function (n) {
      n.addEventListener("click", function () {
        var groupNumber = n.getAttribute("data-group-head");
        var nextCollapsed = collapsedGroups[groupNumber] !== true;
        collapsedGroups[groupNumber] = nextCollapsed;
        n.setAttribute("aria-expanded", nextCollapsed ? "false" : "true");
        var body = n.parentElement && n.parentElement.querySelector(".grp-body");
        if (body) body.classList.toggle("collapsed", nextCollapsed);
      });
    });
    Array.prototype.forEach.call(els.sideScroll.querySelectorAll("[data-view]"), function (n) {
      n.addEventListener("click", function () {
        var f = n.getAttribute("data-file");
        if (f) selectFile(n.getAttribute("data-view"), f);
        else selectView(n.getAttribute("data-view"));
      });
    });
    Array.prototype.forEach.call(els.sideScroll.querySelectorAll("[data-group-block]"), function (n) {
      n.addEventListener("click", function (e) {
        if (e.target.closest("[data-group-head]") || e.target.closest("[data-view]")) return;
        var groupBlock = e.target.closest("[data-group-block]");
        if (groupBlock) selectView(groupBlock.getAttribute("data-group-block"));
      });
    });
  }

  function fileStateTip(f) {
    if (reviewedLive(f)) return "Viewed";
    if (isChangedOnly(f)) return "Changed since it was reviewed: take another look";
    return "Not viewed yet";
  }

  // ---- render: collapsed rail ----
  function renderRail() {
    var h = '<button class="rail-btn" id="expandBtn" aria-label="Expand guide" data-tip="' + esc("Expand the sidebar" + hotkeyHint("H")) + '">'
      + '<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M6 3l4 5-4 5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      + '</button><div class="rail-sep"></div>'
      + '<button class="rail-btn ' + (view === "full" ? "active" : "") + '" data-view="full" aria-label="Full diff"'
      + ' data-tip="' + esc("Full diff" + hotkeyHint("F")) + '">F</button>';
    groups.forEach(function (g) {
      var railLabel = "Group " + g.n + (g.ticket ? " · " + g.ticket : "") + ": " + (g.name || "");
      h += '<button class="rail-btn ' + (view === "g" + g.n ? "active" : "") + '" data-view="g' + g.n + '" aria-label="' + esc(railLabel) + '"'
        + ' data-tip="' + esc(railLabel + (g.n <= 9 ? hotkeyHint(g.n) : "")) + '">'
        + g.n + '<span class="kd" style="background:' + kindColor(g.kind) + '"></span></button>';
    });
    els.rail.innerHTML = h;
    document.getElementById("expandBtn").addEventListener("click", function () { els.body.classList.remove("collapsed"); });
    Array.prototype.forEach.call(els.rail.querySelectorAll("[data-view]"), function (n) {
      n.addEventListener("click", function () { selectView(n.getAttribute("data-view")); });
    });
  }

  // ---- render: the current-view info, hosted in the top bar ----
  // The view name + file-count chip go on the left (after the brand); the
  // reviewed count + progress bar go on the right (before the palette button).
  // Both live in the top bar so the shell spends no vertical space on a separate
  // per-view sub-header.
  function chipHtml(cls, text, tip) {
    return '<span class="filter-chip' + (cls ? " " + cls : "") + '" data-tip="' + esc(tip) + '">' + text + '</span>';
  }
  function renderHead() {
    var total = totalFiles();
    var g = groupByView();
    var title, titleTip, chip, count, rev;
    if (view === "new") {
      var nf = newFilePaths();
      count = nf.length;
      rev = nf.filter(isViewedPath).length;
      title = '<span class="name">New files not in guide</span>';
      titleTip = "Files in the diff that no guide group covers yet. Refresh the diff guide to place them in groups.";
      chip = chipHtml("newfiles", "◉ Not in guide · " + count + " of " + total + " files",
        count + " of the diff's " + total + " files are in no guide group");
    } else if (g) {
      var gfiles = g.files || [];
      count = gfiles.length;
      rev = gfiles.filter(reviewedLive).length;
      title = '<span class="num">' + pad(g.n) + '</span>'
        + (g.ticket ? '<span class="ticket">' + esc(g.ticket) + '</span>' : "")
        + '<span class="name">' + esc(g.name) + '</span>';
      titleTip = "Group " + g.n + ": " + g.name + (g.orient ? "\n" + g.orient : "");
      chip = chipHtml("", "◉ Filtered · " + count + " of " + total + " files",
        "Only this group's " + count + " files are shown. Full diff shows all " + total + hotkeyHint("F") + ".");
    } else {
      count = reviewableTotal();
      rev = reviewedTotal();
      title = '<span class="name">Full diff</span>';
      titleTip = "Every file in the diff";
      chip = chipHtml("full", "○ all " + total + " files", "Showing all " + total + " files in the diff");
    }
    if (commentedOnly) {
      chip += chipHtml("", "◉ Only files with comments", "Narrowed to files with comments. Turn off With comments to see every file in this view.");
    }
    var pct = count ? Math.round((rev / count) * 100) : 0;
    els.viewInfo.innerHTML = '<div class="mh-title" data-tip="' + esc(titleTip) + '">' + title + '</div>' + chip;
    els.viewProg.innerHTML = '<span class="txt">' + rev + '/' + count + ' reviewed</span>'
      + '<span class="bar"><i style="width:' + pct + '%"></i></span>';
    setTip(els.viewProg, rev + " of " + count + " reviewable files in this view are marked Viewed.");
  }

  // Show "Refresh diff guide" only when the guide's file list differs from the
  // diff. While a regeneration is in flight, keep it visible but disabled so a
  // second click can't queue another regen.
  function updateRegenBtn() {
    if (!els.regenBtn) return;
    if (regenInFlight) { els.regenBtn.hidden = false; els.regenBtn.disabled = true; return; }
    els.regenBtn.disabled = false;
    els.regenBtn.hidden = !guideFileListDiffers();
  }

  function renderAll() {
    renderSidebar();
    renderRail();
    renderHead();
    updateRegenBtn();
    renderCommentedBtn(); // its count is the commented files in the diff
    if (spotlightOpen()) renderSpotlight();
  }
