// Retired media: the files no longer exist at the origin, but Cloudflare's
// cache may still hold copies. Answer before the cache with 410 Gone.
const retiredMedia = {
  fetch() {
    return new Response("Gone\n", {
      status: 410,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
        "X-Robots-Tag": "noindex",
      },
    });
  },
};

export default retiredMedia;
