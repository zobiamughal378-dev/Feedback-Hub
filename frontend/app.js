const API_BASE = "/api/feedback";

// Simple stable voter id so "same problem" votes are one-per-visitor.
let voterId = localStorage.getItem("fh_voter_id");
if (!voterId) {
  voterId = "voter_" + Math.random().toString(36).slice(2, 10);
  localStorage.setItem("fh_voter_id", voterId);
}

let META = { categories: [], statuses: [], areas: [] };
let pendingCategory = "suggestion";
let signedIn = false;

// ---------- Utilities ----------
function $(sel) { return document.querySelector(sel); }
function $all(sel) { return Array.from(document.querySelectorAll(sel)); }

function showToast(msg) {
  const toast = $("#toast");
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { toast.hidden = true; }, 2600);
}

function timeAgo(iso) {
  const diffMs = Date.now() - new Date(iso.replace(" ", "T") + "Z").getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso.replace(" ", "T") + "Z").toLocaleDateString();
}

function statusLabel(s) {
  return { new: "New", under_review: "Under review", in_triage: "In triage", fixed: "Fixed", wont_fix: "Won't fix" }[s] || s;
}

async function api(path, opts = {}) {
  const res = await fetch(API_BASE + path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  if (res.status === 204) return null;
  return res.json();
}

// ---------- Navigation ----------
function navigate(target) {
  if (target === "signin") return openSignin();
  $all(".rail-item").forEach((btn) => btn.classList.toggle("active", btn.dataset.nav === target));
  showView(target);
  if (target === "activity") loadFeedbackList();
}

function showView(name) {
  $all(".view").forEach((v) => (v.hidden = true));
  const el = $("#view-" + name);
  if (el) el.hidden = false;
}

// ---------- Meta / dropdowns ----------
async function loadMeta() {
  META = await api("/meta");
  const areaSelects = [$("#fieldArea"), $("#filterArea")];
  areaSelects.forEach((sel) => {
    META.areas.forEach((area) => {
      const opt = document.createElement("option");
      opt.value = area;
      opt.textContent = area;
      sel.appendChild(opt);
    });
  });
}

// ---------- Feedback list (activity view) ----------
async function loadFeedbackList() {
  const params = new URLSearchParams();
  const category = $("#filterCategory").value;
  const area = $("#filterArea").value;
  const status = $("#filterStatus").value;
  const sort = $("#sortOrder").value;
  const q = $("#activitySearch").value.trim();

  if (category) params.set("category", category);
  if (area) params.set("area", area);
  if (status) params.set("status", status);
  if (sort) params.set("sort", sort);
  if (q) params.set("q", q);

  try {
    const items = await api("/?" + params.toString());
    renderFeedbackList(items);
  } catch (err) {
    showToast(err.message);
  }
}

function renderFeedbackList(items) {
  const list = $("#feedbackList");
  const empty = $("#emptyState");
  list.innerHTML = "";

  if (items.length === 0) {
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  items.forEach((item) => {
    const row = document.createElement("div");
    row.className = "fb-row";
    row.innerHTML = `
      <button class="vote-btn" data-vote-id="${item.id}">
        <span class="arrow">▲</span>
        <span class="vote-count">${item.votes}</span>
      </button>
      <div class="fb-body">
        <div class="fb-title-row">
          <p class="fb-title">${escapeHtml(item.title)}</p>
        </div>
        <p class="fb-desc">${escapeHtml(item.description)}</p>
        <div class="fb-meta">
          <span class="pill pill-${item.category}">${item.category}</span>
          <span class="pill status-pill status-${item.status}">${statusLabel(item.status)}</span>
          <span>${escapeHtml(item.area)}</span>
          <span>·</span>
          <span>${escapeHtml(item.author)}</span>
          <span>·</span>
          <span>${timeAgo(item.createdAt)}</span>
        </div>
      </div>
    `;
    row.addEventListener("click", (e) => {
      if (e.target.closest(".vote-btn")) return;
      openDetail(item.id);
    });
    list.appendChild(row);
  });

  $all(".vote-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const id = btn.dataset.voteId;
      try {
        const updated = await api(`/${id}/vote`, {
          method: "POST",
          body: JSON.stringify({ voterId }),
        });
        btn.classList.toggle("voted", updated.voted);
        btn.querySelector(".vote-count").textContent = updated.votes;
      } catch (err) {
        showToast(err.message);
      }
    });
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// ---------- Detail modal ----------
async function openDetail(id) {
  try {
    const item = await api(`/${id}`);
    const card = $("#detailCard");
    card.innerHTML = `
      <div class="modal-titlebar">
        <span>Feedback #${item.id}</span>
        <button class="modal-close" data-close-modal>✕</button>
      </div>
      <div class="modal-body">
        <h2>${escapeHtml(item.title)}</h2>
        <p class="detail-desc">${escapeHtml(item.description)}</p>
        <div class="detail-tags">
          <span class="pill pill-${item.category}">${item.category}</span>
          <span>${escapeHtml(item.area)}</span>
          <select class="status-select" id="statusSelect">
            ${META.statuses.map((s) => `<option value="${s}" ${s === item.status ? "selected" : ""}>${statusLabel(s)}</option>`).join("")}
          </select>
          <span style="margin-left:auto;color:var(--text-tertiary);font-size:12px;">by ${escapeHtml(item.author)} · ${timeAgo(item.createdAt)}</span>
        </div>

        <div class="comments-section">
          <p class="comments-title">Comments (${item.comments.length})</p>
          <div id="commentsList">
            ${
              item.comments.length
                ? item.comments
                    .map(
                      (c) => `
              <div class="comment">
                <div class="comment-head"><strong>${escapeHtml(c.author)}</strong><span>${timeAgo(c.createdAt)}</span></div>
                <div>${escapeHtml(c.body)}</div>
              </div>`
                    )
                    .join("")
                : '<p class="no-comments">No comments yet. Be the first to add context.</p>'
            }
          </div>
          <form class="comment-form" id="commentForm">
            <input type="text" id="commentInput" placeholder="Add a comment…" maxlength="300" required />
            <button type="submit" class="btn-primary">Post</button>
          </form>
        </div>
      </div>
    `;

    $("#statusSelect").addEventListener("change", async (e) => {
      try {
        await api(`/${id}/status`, { method: "PATCH", body: JSON.stringify({ status: e.target.value }) });
        showToast("Status updated");
        loadFeedbackList();
      } catch (err) {
        showToast(err.message);
      }
    });

    $("#commentForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = $("#commentInput");
      if (!input.value.trim()) return;
      try {
        await api(`/${id}/comments`, {
          method: "POST",
          body: JSON.stringify({ body: input.value.trim(), author: signedIn ? "You" : "Anonymous" }),
        });
        openDetail(id); // refresh
      } catch (err) {
        showToast(err.message);
      }
    });

    $("#detailBackdrop").hidden = false;
  } catch (err) {
    showToast(err.message);
  }
}

// ---------- Feedback form modal ----------
function openForm(category) {
  pendingCategory = category || "suggestion";
  $("#feedbackForm").reset();
  $("#fieldCategory").value = pendingCategory;
  $("#formError").hidden = true;
  $("#formBackdrop").hidden = false;
  $("#fieldTitle").focus();
}

function closeAllModals() {
  $all(".modal-backdrop").forEach((m) => (m.hidden = true));
}

async function submitFeedback(e) {
  e.preventDefault();
  const title = $("#fieldTitle").value.trim();
  const description = $("#fieldDescription").value.trim();
  const area = $("#fieldArea").value;
  const author = $("#fieldAuthor").value.trim();
  const category = $("#fieldCategory").value;
  const errorEl = $("#formError");

  if (!title || !description) {
    errorEl.textContent = "Please fill in both the summary and the details.";
    errorEl.hidden = false;
    return;
  }

  try {
    await api("/", {
      method: "POST",
      body: JSON.stringify({ title, description, category, area, author: author || (signedIn ? "You" : "Anonymous") }),
    });
    closeAllModals();
    showToast("Thanks — your feedback was submitted.");
    navigate("activity");
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.hidden = false;
  }
}

// ---------- Sign in modal (decorative, no real auth) ----------
function openSignin() {
  $("#signinBackdrop").hidden = false;
}

function wireSignin() {
  const msOpt = $("#msAccountOption");
  const workOpt = $("#workAccountOption");
  [msOpt, workOpt].forEach((opt) => {
    opt.addEventListener("click", () => {
      msOpt.classList.toggle("selected", opt === msOpt);
      workOpt.classList.toggle("selected", opt === workOpt);
    });
  });
  $("#continueSignin").addEventListener("click", () => {
    signedIn = true;
    closeAllModals();
    showToast("Signed in as Guest — feedback will now show your name.");
  });
}

// ---------- Wiring ----------
function wireNav() {
  $all("[data-nav]").forEach((el) => {
    el.addEventListener("click", () => navigate(el.dataset.nav));
  });
  $all("[data-open-form]").forEach((el) => {
    el.addEventListener("click", () => openForm(el.dataset.openForm));
  });
  $all("[data-toast]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      showToast(el.dataset.toast);
    });
  });
  $all("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closeAllModals);
  });
  $all(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeAllModals();
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAllModals();
  });
}

function wireActivityFilters() {
  ["filterCategory", "filterArea", "filterStatus", "sortOrder"].forEach((id) => {
    $("#" + id).addEventListener("change", loadFeedbackList);
  });
  let debounce;
  $("#activitySearch").addEventListener("input", () => {
    clearTimeout(debounce);
    debounce = setTimeout(loadFeedbackList, 300);
  });
}

function wireHomeSearch() {
  $("#homeSearch").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      navigate("activity");
      $("#activitySearch").value = $("#homeSearch").value;
      loadFeedbackList();
    }
  });
}

async function init() {
  wireNav();
  wireSignin();
  wireActivityFilters();
  wireHomeSearch();
  $("#feedbackForm").addEventListener("submit", submitFeedback);
  await loadMeta();
}

document.addEventListener("DOMContentLoaded", init);
