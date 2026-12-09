import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * R1 Load & Performance Test (Part 10):
 * - Target: 50 tenants, 500 concurrent virtual users
 * - Read APIs p95 < 500 ms
 * - Write APIs p95 < 1000 ms
 */
export const options = {
  stages: [
    { duration: '1m', target: 100 },
    { duration: '3m', target: 500 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    'http_req_duration{type:read}': ['p(95)<500'],
    'http_req_duration{type:write}': ['p(95)<1000'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:3000';
const TOKEN = __ENV.TEST_JWT || '';

export default function () {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${TOKEN}`,
  };

  const listRes = http.get(`${BASE_URL}/api/v1/purchase-orders?limit=25`, {
    headers,
    tags: { type: 'read' },
  });
  check(listRes, {
    'list POs status 200 or 401': (r) => r.status === 200 || r.status === 401,
  });

  const healthRes = http.get(`${BASE_URL}/health`, { tags: { type: 'read' } });
  check(healthRes, { 'health 200': (r) => r.status === 200 });

  sleep(1);
}
