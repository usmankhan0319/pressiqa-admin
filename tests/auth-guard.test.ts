import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// next/headers: the incoming request's cookie header.
const cookieHeader = { value: "pq_session=abc123" as string | null };
vi.mock("next/headers", () => ({
  headers: async () => new Headers(cookieHeader.value ? { cookie: cookieHeader.value } : {}),
}));

// next/navigation: redirect() throws, like the real one.
class RedirectError extends Error {
  constructor(public url: string) {
    super(`NEXT_REDIRECT:${url}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectError(url);
  },
}));

const { requirePageUser, currentUser, fetchSessionUser } = await import("@/auth/guard");

const user = {
  id: "u1",
  email: "editor@example.com",
  name: "Editor",
  role: { key: "editor", name: "Editor" },
  permissions: ["dashboard.view", "blog.view"],
};

const fetchMock = vi.fn();

beforeEach(() => {
  process.env.BACKEND_URL = "http://backend.test/";
  cookieHeader.value = "pq_session=abc123";
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("admin requirePageUser", () => {
  it("calls the backend /auth/me/ with the incoming cookie and no caching", async () => {
    fetchMock.mockResolvedValue(json(200, { data: { user } }));
    await requirePageUser("dashboard.view");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://backend.test/api/v1/auth/me/");
    expect(init.cache).toBe("no-store");
    expect(init.headers.cookie).toBe("pq_session=abc123");
  });

  it("401 from the backend redirects to /admin/login/", async () => {
    fetchMock.mockResolvedValue(json(401, { error: { code: "unauthorized" } }));
    await expect(requirePageUser("dashboard.view")).rejects.toMatchObject({ url: "/admin/login/" });
  });

  it("no cookie at all redirects to login without calling the backend", async () => {
    cookieHeader.value = null;
    await expect(requirePageUser()).rejects.toMatchObject({ url: "/admin/login/" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("200 with the needed permissions returns the user", async () => {
    fetchMock.mockResolvedValue(json(200, { data: { user } }));
    await expect(requirePageUser("dashboard.view", "blog.view")).resolves.toEqual(user);
  });

  it("missing permission redirects to the dashboard's forbidden notice", async () => {
    fetchMock.mockResolvedValue(json(200, { data: { user } }));
    await expect(requirePageUser("users.manage")).rejects.toMatchObject({ url: "/admin/?denied=1" });
  });

  it("backend errors are thrown, not treated as signed out", async () => {
    fetchMock.mockResolvedValue(json(503, { error: { code: "unavailable" } }));
    await expect(requirePageUser()).rejects.toThrow(/503/);
  });

  it("currentUser() returns null on 401 (login page uses it)", async () => {
    fetchMock.mockResolvedValue(json(401, {}));
    await expect(currentUser()).resolves.toBeNull();
    await expect(fetchSessionUser(null)).resolves.toBeNull();
  });
});
