import http from "k6/http";
import { check, group, sleep } from "k6";

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:3000";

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
  },
};

export default function () {
  group("health", () => {
    const res = http.get(`${BASE_URL}/api/health`);
    check(res, { "health 200": (r) => r.status === 200 });
  });
  sleep(0.5);

  group("public browse", () => {
    const home = http.get(`${BASE_URL}/`);
    check(home, { "home 200": (r) => r.status === 200 });
    sleep(1);

    const courses = http.get(`${BASE_URL}/courses`);
    check(courses, { "courses 200": (r) => r.status === 200 });
    sleep(1);

    const teachers = http.get(`${BASE_URL}/teachers`);
    check(teachers, { "teachers 200": (r) => r.status === 200 });
    sleep(1);
  });

  group("auth pages", () => {
    const login = http.get(`${BASE_URL}/login?next=%2Fcheckout%2Fmath-3rd-secondary`);
    check(login, { "login 200": (r) => r.status === 200 });
    sleep(0.5);

    const reg = http.get(`${BASE_URL}/register?role=teacher`);
    check(reg, { "register 200": (r) => r.status === 200 });
    sleep(0.5);
  });
}
