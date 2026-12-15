const { createClient } = window.supabase;

let db;
let currentUser = null;
let currentProfile = null;
let authMode = "login";

const $ = (id) => document.getElementById(id);
const view = $("view");

function message(text, target = "app-message") {
  const element = $(target);
  if (element) element.textContent = text || "";
}

async function initialize() {
  try {
    const config = await window.safeReturn.getConfig();

    if (!config.url || !config.key) {
      message("Supabase URL and Publishable Key are not configured. Configure them before signing in.", "auth-message");
      return;
    }

    db = createClient(config.url, config.key);

    $("login-tab").addEventListener("click", () => setAuthMode("login"));
    $("signup-tab").addEventListener("click", () => setAuthMode("signup"));
    $("auth-form").addEventListener("submit", handleAuth);
    $("logout-btn").addEventListener("click", logout);

    $("navigation").addEventListener("click", (event) => {
      const button = event.target.closest("[data-page]");
      if (button) openPage(button.dataset.page);
    });

    view.addEventListener("click", async (event) => {
      const button = event.target.closest("[data-action]");
      if (!button) return;

      if (button.dataset.action === "moderate") {
        await moderate(
          button.dataset.id,
          button.dataset.status,
          button.dataset.public === "true"
        );
      }

      if (button.dataset.action === "save-user") {
        await saveUser(button.dataset.id, button.dataset.active === "true");
      }
    });

    const { data, error } = await db.auth.getSession();
    if (error) throw error;

    if (data.session) {
      currentUser = data.session.user;
      await loadProfile();
    } else {
      showAuth();
    }

    db.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        currentUser = null;
        currentProfile = null;
        showAuth();
      }
    });
  } catch (error) {
    message(error.message, "auth-message");
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const signup = mode === "signup";

  $("login-tab").classList.toggle("active", !signup);
  $("signup-tab").classList.toggle("active", signup);
  $("auth-name").hidden = !signup;
  $("name-label").hidden = !signup;
  $("auth-name").required = signup;
  $("auth-submit").textContent = signup ? "Create Account" : "Login";
  message("", "auth-message");
}

async function handleAuth(event) {
  event.preventDefault();
  message("Please wait...", "auth-message");

  const email = $("auth-email").value.trim();
  const password = $("auth-password").value;
  const fullName = $("auth-name").value.trim();

  try {
    if (authMode === "signup") {
      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } }
      });
      if (error) throw error;

      if (data.session) {
        currentUser = data.user;
        await loadProfile();
      } else {
        message("Account created. Check your email to confirm your account.", "auth-message");
      }
    } else {
      const { data, error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw error;
      currentUser = data.user;
      await loadProfile();
    }
  } catch (error) {
    message(error.message, "auth-message");
  }
}

async function loadProfile() {
  const { data, error } = await db
    .from("profiles")
    .select("*")
    .eq("id", currentUser.id)
    .single();

  if (error) {
    message(error.message, "auth-message");
    return;
  }

  currentProfile = data;

  if (!currentProfile.is_active) {
    await db.auth.signOut();
    message("Your account is inactive. Contact an administrator.", "auth-message");
    return;
  }

  showApp();
  openPage("dashboard");
}

function showAuth() {
  $("auth-screen").hidden = false;
  $("app-screen").hidden = true;
}

function showApp() {
  $("auth-screen").hidden = true;
  $("app-screen").hidden = false;
  $("user-info").textContent =
    `${currentProfile.full_name || currentUser.email} (${currentProfile.role})`;

  document.querySelectorAll('[data-role="staff"]').forEach((element) => {
    element.hidden = !["Moderator", "Admin"].includes(currentProfile.role);
  });

  document.querySelectorAll('[data-role="admin"]').forEach((element) => {
    element.hidden = currentProfile.role !== "Admin";
  });
}

async function logout() {
  await db.auth.signOut();
  currentUser = null;
  currentProfile = null;
  showAuth();
}

function openPage(page) {
  const pages = {
    dashboard: ["Dashboard", renderDashboard],
    directory: ["Public Reports", renderDirectory],
    "my-reports": ["My Reports", renderMyReports],
    submit: ["Submit Missing Person Report", renderSubmitForm],
    moderation: ["Moderation", renderModeration],
    admin: ["Admin Panel", renderAdmin]
  };

  if (!pages[page]) return;
  if (page === "moderation" && !["Moderator", "Admin"].includes(currentProfile.role)) return;
  if (page === "admin" && currentProfile.role !== "Admin") return;

  $("page-title").textContent = pages[page][0];
  document.querySelectorAll("#navigation button").forEach((button) => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  message("");
  pages[page][1]();
}

function renderDashboard() {
  view.innerHTML = `
    <div class="panel">
      <h2>Welcome to SafeReturn</h2>
      <p>Help your community share and find missing-person information.</p>
      <p>Browse public reports or submit a new report.</p>
    </div>
    <div class="grid">
      <div class="stat-card"><h3>Public Reports</h3><p>Browse available reports.</p></div>
      <div class="stat-card"><h3>My Reports</h3><p>Track reports you submitted.</p></div>
    </div>`;
}

function renderSubmitForm() {
  view.innerHTML = `
    <form id="report-form" class="panel">
      <h2>Missing Person Information</h2>
      <label>Missing person's name</label>
      <input name="missing_person_name" required>
      <label>Age</label>
      <input name="age" type="number" min="0">
      <label>Gender</label>
      <select name="gender">
        <option value="">Select</option><option>Male</option><option>Female</option>
        <option>Other</option><option>Unknown</option>
      </select>
      <label>Last seen date</label>
      <input name="last_seen_date" type="date" required>
      <label>Last seen location</label>
      <input name="last_seen_location" required>
      <label>Description</label>
      <textarea name="description" required></textarea>
      <label>Photo URL (optional)</label>
      <input name="photo_url" type="url">
      <hr>
      <h2>Submitter Contact (Private)</h2>
      <label>Contact name</label>
      <input name="contact_name" required>
      <label>Phone number</label>
      <input name="phone" type="tel" required>
      <label>GD reference (optional)</label>
      <input name="gd_reference">
      <button class="primary" type="submit">Submit Report</button>
    </form>`;

  $("report-form").addEventListener("submit", submitReport);
}

async function submitReport(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  const value = (name) => form.get(name)?.toString().trim() || null;
  message("Submitting report...");

  try {
    const report = {
      created_by: currentUser.id,
      missing_person_name: value("missing_person_name"),
      age: value("age") ? Number(value("age")) : null,
      gender: value("gender"),
      last_seen_date: value("last_seen_date"),
      last_seen_location: value("last_seen_location"),
      description: value("description"),
      photo_url: value("photo_url"),
      status: "Missing",
      is_public: true
    };

    const { data, error } = await db
      .from("missing_reports")
      .insert(report)
      .select("id")
      .single();

    if (error) throw error;

    const { error: contactError } = await db
      .from("report_private_contacts")
      .insert({
        report_id: data.id,
        contact_name: value("contact_name"),
        phone: value("phone"),
        gd_reference: value("gd_reference")
      });

    if (contactError) {
      message("Report was created, but private contact details were not saved. Contact support.");
      return;
    }

    message("Report submitted successfully.");
    openPage("my-reports");
  } catch (error) {
    message(error.message);
  }
}

async function renderDirectory() {
  view.innerHTML = `<div class="panel">Loading public reports...</div>`;
  const { data, error } = await db
    .from("missing_reports")
    .select("*")
    .eq("is_public", true)
    .order("created_at", { ascending: false });

  if (error) {
    view.innerHTML = `<div class="panel">${escapeHTML(error.message)}</div>`;
    return;
  }

  view.innerHTML = data.length
    ? data.map(reportCard).join("")
    : `<div class="panel">No public reports available.</div>`;
}

async function renderMyReports() {
  const { data, error } = await db
    .from("missing_reports")
    .select("*")
    .eq("created_by", currentUser.id)
    .order("created_at", { ascending: false });

  if (error) {
    view.innerHTML = `<div class="panel">${escapeHTML(error.message)}</div>`;
    return;
  }

  view.innerHTML = data.length
    ? data.map(reportCard).join("")
    : `<div class="panel">You have not submitted any reports.</div>`;
}

function reportCard(report) {
  const photo = report.photo_url ? safeImageURL(report.photo_url) : "";
  return `
    <article class="report-card">
      <h3>${escapeHTML(report.missing_person_name)}</h3>
      <p><b>Report:</b> ${escapeHTML(report.report_number || "Pending")}</p>
      <p><b>Age:</b> ${escapeHTML(report.age ?? "Not provided")}</p>
      <p><b>Last seen:</b> ${escapeHTML(report.last_seen_date || "Not provided")}</p>
      <p><b>Location:</b> ${escapeHTML(report.last_seen_location || "Not provided")}</p>
      <p><b>Status:</b> ${escapeHTML(report.status)}</p>
      <p>${escapeHTML(report.description || "")}</p>
      ${photo ? `<img src="${photo}" alt="Report photo">` : ""}
    </article>`;
}

