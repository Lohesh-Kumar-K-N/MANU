const JSON_HEADERS = { "Content-Type": "application/json" };

async function request(url, options = {}) {
  const res = await fetch(url, options);
  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await res.json().catch(() => null)
    : await res.text().catch(() => null);

  if (!res.ok) {
    const message =
      (data && typeof data === "object" && (data.detail || data.message)) ||
      (typeof data === "string" && data) ||
      `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data;
}

export const api = {
  health: () => request("/api/health"),

  getSamples: () => request("/api/sample-petitions"),

  analysePetition: (payload) =>
    request("/api/analyse", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),

  analyseBatch: (file, saveToDb = true) => {
    const form = new FormData();
    form.append("file", file);
    return request(`/api/analyse-batch?save_to_db=${saveToDb ? "true" : "false"}`, {
      method: "POST",
      body: form,
    });
  },

  listPetitions: ({ department, urgency, status, search, limit = 100 } = {}) => {
    const params = new URLSearchParams();
    if (department) params.set("department", department);
    if (urgency) params.set("urgency", urgency);
    if (status) params.set("status", status);
    if (search) params.set("search", search);
    params.set("limit", String(limit));
    return request(`/api/petitions?${params.toString()}`);
  },

  getPetition: (code) => request(`/api/petitions/${encodeURIComponent(code)}`),

  saveOfficerDecision: (code, payload) =>
    request(`/api/petitions/${encodeURIComponent(code)}/decision`, {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),

  saveDuplicateDecision: (code, payload) =>
    request(`/api/petitions/${encodeURIComponent(code)}/duplicate-decision`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),

  explainLocal: (payload) =>
    request("/api/xai/explain", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),

  whatChanged: (payload) =>
    request("/api/xai/what-changed", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),

  getXaiExperiments: () => request("/api/xai/experiments"),

  getBenchmarks: () => request("/api/benchmarks"),
};
