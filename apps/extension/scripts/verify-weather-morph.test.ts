import { expect, test } from "bun:test";
import { weatherMorphGeometry } from "../src/components/newtab/weather/weather-widget";

test("collapsed weather panel shares the base widget centre", () => {
	const baseWidth = 172;
	const panelWidth = 356;
	const { dx, dy, scaleX, scaleY } = weatherMorphGeometry(baseWidth, panelWidth);

	// Scaling about the centre keeps both box centres on the same point,
	// so the card grows towards all four sides instead of down and right.
	expect(panelWidth / 2 + dx).toBeCloseTo(baseWidth / 2, 6);
	expect(400 / 2 + dy).toBeCloseTo(172 / 2, 6);
	expect(scaleX).toBeCloseTo(baseWidth / panelWidth, 6);
	expect(scaleY).toBeCloseTo(172 / 400, 6);
	expect(dx).toBe(-92);
	expect(dy).toBe(-114);
});

test("an expanded base stays centred without resizing horizontally", () => {
	const { dx, scaleX } = weatherMorphGeometry(356, 356);
	expect(dx).toBe(0);
	expect(scaleX).toBe(1);
});
