/**
 * Safari learned `color-mix()` in 16.2, and an iPhone 7 stops at 15.8. Tailwind's
 * own fallback paints such a colour solid, which turns a 10% wash into a slab.
 *
 * Nearly every mix here only lets one colour down towards transparent, and that is
 * plain alpha: `color-mix(in srgb, var(--x) 10%, transparent)` is exactly
 * `rgb(var(--x-rgb) / 10%)`. This rewrites the first into the second after
 * Tailwind has run, and states the `--x-rgb` channels beside every `--x` they
 * are read from. A mix it cannot rewrite is left as it was, behind `@supports`.
 */

/** Set from a `style` attribute, which no stylesheet shows: see `hueStyle` and `tintStyle`. */
const INLINE_COLORS = new Set(["--hue", "--tint"]);
/** What those two point at, so their channels are stated whether a rule reads them or not. */
const RAMP_COLOR = /^--ll-c\d$/;

const MIX = "color-mix(";
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const VAR = /^var\(\s*(--[\w-]+)\s*(?:,(.*))?\)$/s;
const CLEAR = new Set(["transparent", "#0000", "#00000000"]);
const KEYWORD_HEX = { white: "#ffffff", black: "#000000" };

/** The index just past the bracket that closes the one opened before `start`. */
function closingIndex(text, start) {
  let depth = 1;
  let index = start;
  while (index < text.length && depth > 0) {
    if (text[index] === "(") depth += 1;
    if (text[index] === ")") depth -= 1;
    index += 1;
  }
  return index;
}

function splitArguments(text) {
  const parts = [""];
  let depth = 0;
  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) parts.push("");
    else parts[parts.length - 1] += char;
  }
  return parts.map((part) => part.trim());
}

/** `var(--x) 10%` or `#fff 10%`, cut into its colour and its share. */
function splitStop(stop) {
  const isCall = stop.startsWith("var(");
  const end = isCall ? closingIndex(stop, "var(".length) : stop.search(/\s|$/);
  return { color: stop.slice(0, end), share: stop.slice(end).trim() };
}

/** A colour as bare channels, or null where that cannot be said. */
function toChannels(color, isKnown) {
  const value = (KEYWORD_HEX[color.trim()] ?? color).trim();
  if (HEX.test(value)) {
    const digits = value.slice(1);
    const full = digits.length === 3 ? digits.replace(/./g, "$&$&") : digits;
    return [0, 2, 4].map((at) => Number.parseInt(full.slice(at, at + 2), 16)).join(" ");
  }
  const match = VAR.exec(value);
  if (!match || !isKnown(match[1])) return null;
  if (match[2] === undefined) return `var(${match[1]}-rgb)`;
  const fallback = toChannels(match[2], isKnown);
  return fallback === null ? null : `var(${match[1]}-rgb, ${fallback})`;
}

function rewriteMix(body, isKnown) {
  const [space, stop, other, ...rest] = splitArguments(body);
  if (rest.length > 0 || !stop || !space.startsWith("in ") || !CLEAR.has(other)) return null;
  const { color, share } = splitStop(stop);
  const channels = share === "" ? null : toChannels(color, isKnown);
  return channels === null ? null : `rgb(${channels} / ${share})`;
}

function rewriteValue(value, isKnown) {
  let out = "";
  let from = 0;
  let at = value.indexOf(MIX);
  while (at !== -1) {
    const end = closingIndex(value, at + MIX.length);
    const mix = value.slice(at, end);
    out += value.slice(from, at) + (rewriteMix(mix.slice(MIX.length, -1), isKnown) ?? mix);
    from = end;
    at = value.indexOf(MIX, end);
  }
  return out + value.slice(from);
}

/** Every custom property that is a plain colour wherever it is set. */
function findColors(root) {
  const valuesByName = new Map();
  root.walkDecls(/^--/, (decl) => {
    valuesByName.set(decl.prop, [...(valuesByName.get(decl.prop) ?? []), decl.value]);
  });
  const colors = new Set([...valuesByName.keys(), ...INLINE_COLORS]);
  let before = 0;
  while (before !== colors.size) {
    before = colors.size;
    for (const [name, values] of valuesByName) {
      const isColor = values.every((value) => toChannels(value, (key) => colors.has(key)) !== null);
      if (!isColor) colors.delete(name);
    }
  }
  return colors;
}

/** The names whose channels something reads, and the names those are read from. */
function findNeeded(root) {
  const needed = new Set();
  const collect = (value) => {
    for (const [, name] of value.matchAll(/var\(\s*(--[\w-]+)-rgb\b/g)) needed.add(name);
  };
  root.walkDecls((decl) => collect(decl.value));
  for (const name of needed) {
    root.walkDecls(name, (decl) => {
      for (const [, source] of decl.value.matchAll(/var\(\s*(--[\w-]+)/g)) needed.add(source);
    });
  }
  return needed;
}

function legacyAlpha() {
  return {
    postcssPlugin: "legacy-alpha",
    OnceExit(root) {
      const colors = findColors(root);
      const isKnown = (name) => colors.has(name);

      root.walkDecls((decl) => {
        if (decl.value.includes(MIX)) decl.value = rewriteValue(decl.value, isKnown);
      });

      const needed = findNeeded(root);
      root.walkDecls(/^--/, (decl) => {
        const isNeeded = needed.has(decl.prop) || RAMP_COLOR.test(decl.prop);
        if (!isNeeded || !isKnown(decl.prop)) return;
        decl.cloneAfter({ prop: `${decl.prop}-rgb`, value: toChannels(decl.value, isKnown) });
      });

      // Nothing left inside needs the test, so every browser may have it.
      root.walkAtRules("supports", (rule) => {
        if (!rule.params.includes(MIX)) return;
        let hasMix = false;
        rule.walkDecls((decl) => {
          hasMix ||= decl.value.includes(MIX);
        });
        if (!hasMix) rule.replaceWith(rule.nodes);
      });
    },
  };
}

legacyAlpha.postcss = true;

module.exports = legacyAlpha;
