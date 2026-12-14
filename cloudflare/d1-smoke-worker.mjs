export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "GET" || url.pathname !== "/healthz") {
      return new Response("Not found", { status: 404 });
    }

    try {
      const results = await env.BUILDER_SCOUT_DB.batch([
        env.BUILDER_SCOUT_DB.prepare("SELECT 1 AS value"),
        env.BUILDER_SCOUT_DB.prepare("SELECT 2 AS value"),
      ]);
      const values = results.map((result) => result.results?.[0]?.value);
      if (values[0] !== 1 || values[1] !== 2) {
        return Response.json({ status: "unavailable" }, { status: 503 });
      }
      return Response.json({ status: "ok", d1: true });
    } catch {
      return Response.json({ status: "unavailable" }, { status: 503 });
    }
  },
};
