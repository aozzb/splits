/** The browser test gets its own database, splits_e2e_test. */
export const DATABASE_NAME = "e2e";

/** Signs session cookies for the test server only. It protects nothing, so it can be public. */
export const AUTH_SECRET = "only-for-the-browser-test-not-a-real-secret";
