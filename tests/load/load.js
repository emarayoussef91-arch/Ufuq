// k6 load test — DEMO MODE ONLY.
// The target server must run in demo mode (no Supabase env configured).
// Do NOT point this at a Supabase-backed deployment unless the user explicitly
// confirmed that .env.local Supabase is staging; this script never reads .env.local.
//
// Usage:
//   k6 run load.js
//   k6 run -e BASE_URL=http://127.0.0.1:3100 -e DEMO_ROLE=teacher load.js
//
// Demo login is represented by the same httpOnly cookie that demoSignInAction sets:
//   ufuq_demo_role=student|teacher|admin
import http from "k6/http";
import { check, group, sleep } from "k6";

const BASE_URL = (__ENV.BASE_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const COOKIE_URL = `${BASE_URL}/`;
const DEMO_COOKIE = "ufuq_demo_role";
const DEMO_ROLE = __ENV.DEMO_ROLE || "student";
const VALID_ROLES = ["student", "teacher", "admin"];

if (!VALID_ROLES.includes(DEMO_ROLE)) {
  throw new Error(`DEMO_ROLE must be one of: ${VALID_ROLES.join(", ")}`);
}

const ROLE_HOME = {
  student: "/dashboard",
  teacher: "/teacher",
  admin: "/admin",
};

export const options = {
  stages: [
    { duration: "15s", target: 50 },
    { duration: "30s", target: 100 },
    { duration: "30s", target: 150 },
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<1000"],
    checks: ["rate>0.99"],
  },
};

export function setup() {
  const res = http.get(`${BASE_URL}/api/health`);
  if (res.status !== 200) {
    throw new Error(`Health check failed: ${res.status} ${res.body}`);
  }
  return { role: DEMO_ROLE };
}

function tag(flow) {
  return { tags: { flow } };
}

export default function (data) {
  const role = data?.role || DEMO_ROLE;
  const home = ROLE_HOME[role];
  const jar = http.cookieJar();

  group("health", () => {
    const res = http.get(`${BASE_URL}/api/health`, tag("health"));
    check(res, { "health 200": (r) => r.status === 200 });
  });
  sleep(0.2);

  group("public browse", () => {
    const homeRes = http.get(`${BASE_URL}/`, tag("public"));
    check(homeRes, { "home 200": (r) => r.status === 200 });
    sleep(0.5);

    const courses = http.get(`${BASE_URL}/courses`, tag("public"));
    check(courses, { "courses 200": (r) => r.status === 200 });
    sleep(0.5);

    const filtered = http.get(`${BASE_URL}/courses?category=math&q=math`, tag("public"));
    check(filtered, { "courses filter 200": (r) => r.status === 200 });
    sleep(0.5);

    const teachers = http.get(`${BASE_URL}/teachers`, tag("public"));
    check(teachers, { "teachers 200": (r) => r.status === 200 });
    sleep(0.5);
  });

  group("login gate (unauthenticated)", () => {
    jar.clear(COOKIE_URL);

    const login = http.get(`${BASE_URL}/login?next=%2Fcheckout%2Fmath-3rd-secondary`, tag("login"));
    check(login, { "login page 200": (r) => r.status === 200 });
    sleep(0.3);

    const reg = http.get(`${BASE_URL}/register?role=teacher`, tag("login"));
    check(reg, { "register page 200": (r) => r.status === 200 });
    sleep(0.3);

    const guarded = http.get(`${BASE_URL}${home}`, {
      redirects: 0,
      tags: { flow: "login" },
    });
    check(guarded, {
      "protected page redirects when logged out": (r) => r.status === 307 || r.status === 302,
      "login redirect keeps safe next path": (r) => {
        const loc = r.headers.Location || r.headers.location || "";
        return loc.includes("/login") && loc.includes("next=");
      },
    });
    sleep(0.3);
  });

  group("logged-in flow (demo login)", () => {
    // Equivalent to completing demoSignInAction, then following its role redirect.
    jar.set(COOKIE_URL, DEMO_COOKIE, role);

    const dash = http.get(`${BASE_URL}${home}`, tag("logged-in"));
    check(dash, {
      [`${home} 200 logged in`]: (r) => r.status === 200,
      [`${home} not bounced to login`]: (r) => !String(r.url).includes("/login"),
    });
    sleep(0.5);

    for (const path of ["/profile", "/notifications", "/orders", "/certificates"]) {
      const res = http.get(`${BASE_URL}${path}`, tag("logged-in"));
      check(res, {
        [`logged-in ${path} 200`]: (r) => r.status === 200,
        [`logged-in ${path} not bounced to login`]: (r) => !String(r.url).includes("/login"),
      });
      sleep(0.3);
    }

    // Role isolation: the role home must not send the user to a different role's portal.
    const wrongRolePath = role === "admin" ? "/teacher" : "/admin";
    const forbidden = http.get(`${BASE_URL}${wrongRolePath}`, {
      redirects: 0,
      tags: { flow: "logged-in" },
    });
    check(forbidden, {
      "wrong-role route redirects": (r) => r.status === 307 || r.status === 302,
    });
    sleep(0.3);

    jar.clear(COOKIE_URL);
  });
}
