export default {
  async fetch(request: Request, env: any, ctx: ExecutionContext): Promise<Response> {
    try {
      if (env.ASSETS) {
        return await env.ASSETS.fetch(request);
      }
    } catch (e) {
      // ignore
    }
    return new Response("Samriddhi Travels Frontend Worker", {
      headers: { "content-type": "text/plain" },
    });
  },
};
