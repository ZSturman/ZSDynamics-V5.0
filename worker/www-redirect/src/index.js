// 301 every www request to the same path and query on the apex domain.
export const CANONICAL_HOST = "zacharysturman.com";

export function canonicalUrl(requestUrl) {
  const url = new URL(requestUrl);
  url.protocol = "https:";
  url.hostname = CANONICAL_HOST;
  url.port = "";
  return url.toString();
}

const worker = {
  fetch(request) {
    return new Response(null, {
      status: 301,
      headers: {
        Location: canonicalUrl(request.url),
        "Cache-Control": "public, max-age=86400",
      },
    });
  },
};

export default worker;
