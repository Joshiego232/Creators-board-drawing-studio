import assert from "node:assert/strict";
import test from "node:test";
import { BRUSH_CATEGORIES, generateDefaultBrushLibrary } from "./defaultLibrary";

test("the default library contains exactly 105 brushes in ten categories", () => {
  const brushes = generateDefaultBrushLibrary();

  assert.equal(brushes.length, 105);
  assert.equal(BRUSH_CATEGORIES.length, 10);
  assert.equal(BRUSH_CATEGORIES.reduce((total, category) => total + category.count, 0), 105);
});

test("every built-in brush has valid shape and grain textures", () => {
  const brushes = generateDefaultBrushLibrary();

  for (const brush of brushes) {
    for (const texture of [brush.shape, brush.grain]) {
      assert.equal(texture.width, 64);
      assert.equal(texture.height, 64);
      assert.equal(texture.rgba.length, 64 * 64 * 4);
    }
    assert.equal(brush.source, "builtin");
  }
});

test("brush generation is deterministic", () => {
  const first = generateDefaultBrushLibrary();
  const second = generateDefaultBrushLibrary();

  assert.deepEqual(first[0], second[0]);
  assert.deepEqual(first[104], second[104]);
});
