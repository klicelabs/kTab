import { expect, test } from "bun:test";
import {
	weatherMorphGeometry,
	weatherMorphTransforms,
	weatherViewportOffset,
} from "../src/components/newtab/weather/weather-widget";

const rect = (left: number, top: number, width: number, height: number) =>
	({ left, top, width, height }) as DOMRect;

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

test("collapsed and expanded transforms share one translate", () => {
	const { scaleX, scaleY } = weatherMorphGeometry(172, 356);
	const { collapsed, expanded } = weatherMorphTransforms(
		{ x: -92, y: -114 },
		scaleX,
		scaleY,
	);

	const translate = (value: string) => value.slice(0, value.indexOf(") scale") + 1);
	expect(translate(collapsed)).toBe("translate(-92px, -114px)");
	expect(translate(expanded)).toBe(translate(collapsed));
	expect(expanded).toBe("translate(-92px, -114px) scale(1, 1)");
});

test("viewport offset keeps the panel centred on the widget when there is room", () => {
	const anchor = rect(200, 200, 172, 172);
	const offset = weatherViewportOffset(anchor, 356, 400, 1440, 900);

	expect(offset.x).toBe(-92);
	expect(offset.y).toBe(-114);
	expect(anchor.left + offset.x + 356 / 2).toBeCloseTo(200 + 172 / 2, 6);
	expect(anchor.top + offset.y + 400 / 2).toBeCloseTo(200 + 172 / 2, 6);
});

test("viewport offset clamps a widget near the right and bottom edges", () => {
	const anchor = rect(1300, 700, 172, 172);
	const offset = weatherViewportOffset(anchor, 356, 400, 1440, 900);

	expect(anchor.left + offset.x).toBe(1440 - 16 - 356);
	expect(anchor.top + offset.y).toBe(900 - 16 - 400);
});
