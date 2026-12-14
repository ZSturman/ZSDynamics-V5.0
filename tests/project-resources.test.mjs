import assert from "node:assert/strict";
import test from "node:test";

import { resourceAction } from "../lib/product-presentation.ts";

test("downloads and installers are recognised as download actions", () => {
  assert.equal(resourceAction({ type: "website", label: "x", url: "https://example.com/pkg-1.0-py3-none-any.whl" }), "download");
  assert.equal(resourceAction({ type: "download", label: "Install firmware", url: "https://zsturman.github.io/Hue-Light-Control/" }), "download");
  assert.equal(resourceAction({ type: "apple", label: "App Store", url: "https://apps.apple.com/app/id1" }), "store");
  assert.equal(resourceAction({ type: "github", label: "Source code", url: "https://github.com/ZSturman/x" }), "source");
});
