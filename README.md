# @xlfont/craft

Remake fonts in the browser. `@xlfont/craft` reads a font, runs your own effect on every glyph and writes the result back as a working font file.

 - **keeps the font working**: the new outlines are patched into the original file, so kerning ( `GPOS` / `kern` ), ligatures and alternates ( `GSUB` ) and other tables stay as they are.
 - **any outline format**: TrueType and CFF ( `.otf` ) fonts are both accepted; the output is always TrueType ( `.ttf` ).
 - **variable fonts**: pick a location ( `{wght: 700}` ) and get a static font of that instance ( `gvar`, `avar` and `HVAR` are applied ).
 - **partial fonts**: only the characters you need, plus the glyphs they can turn into through `GSUB`.
 - **tools for effects**: stroke, boolean operations, band clipping and rasterized coverage of outlines.

Try it in the [demo](https://xlfont.github.io/craft/), or run it locally with `npm start` after `npm install` ( `./build` first ). `./pages push` publishes the demo to GitHub Pages ( `gh-pages` branch ).


## Installation

    npm install --save @xlfont/craft

`@plotdb/opentype.js` is required. The outline tools use two optional libraries:

 - `pathkit-wasm` ( Skia's path ops ) for `stroke` and friends
 - `paper` ( 0.12 ) for boolean operations ( `bool`, `clean`, `dilate` ... )

```html
<script src="opentype.min.js"></script>
<script src="pathkit.js"></script>
<script src="paper-core.min.js"></script>
<script src="@xlfont/craft/dist/index.min.js"></script>
```


## Usage

```js
await xfcraft.init({wasm: "/path/to/pathkit-wasm/bin/"});   // only needed for PathKit based tools
var font = xfcraft.open(arrayBuffer);                         // ttf / otf, or an opentype.js Font
var ret = await xfcraft.make({
  font: font,
  effect: function(cmds, ctx) { return xfcraft.lib.stroke(cmds, ctx.upm * 0.03); },
  loc: {wght: 700},
  codes: [72, 101, 108, 111],
  name: {family: "My Hollow Font", copyright: "Modified with my tool."}
});
// ret.buffer: ArrayBuffer of the new font
```

### Outlines

Outlines are lists of path commands, the same as `opentype.js`: `{type: "M" | "L" | "Q" | "C" | "Z", x, y, x1, y1, x2, y2}`, in font units with y up. An effect gets the outline of a glyph and returns a new one. Return contours in a consistent direction ( the font is filled with the nonzero rule ).

### API

 - `xfcraft.init({wasm})`: initialize PathKit ( `wasm`: directory of `pathkit.wasm` ). Resolves to `null` when `pathkit.js` is not loaded.
 - `xfcraft.open(src)`: `src` is an `ArrayBuffer` / `Uint8Array` of a ttf / otf file, or an `opentype.js` Font. Returns a font with:
   - `upm`, `count` ( number of glyphs ), `axes` ( `[{tag, min, def, max}]` ), `instances`, `names`, `cmap` ( `{code: gid}` )
   - `glyphOf(code)`: glyph id of a character
   - `advance(gid, loc)`: advance width only
   - `outline(gid, loc)`: `{cmds, adv}` of a glyph, at an optional location of a variable font
 - `xfcraft.make(opt)`: make a new font. Resolves to `{buffer, family, glyphs, size, errors}`; `errors` lists glyphs ( `{gid, error}` ) whose outline couldn't be read or whose effect threw, which are left empty. Options:
   - `font`: from `open`
   - `effect`: a function `(cmds, ctx) -> cmds`, an effect object ( `{run, params}` ) or the key of a registered effect. `ctx`: `{upm, adv, gid, code, p, font}`; `p` is the params.
   - `params`: params of the effect, defaults to the `value` of each param
   - `loc`: location for variable fonts ( default: the default location )
   - `codes`: only these characters ( and glyphs reachable from them through `GSUB` ); other glyphs become empty
   - `name`: `{family ( required ), style, copyright, description, license, licenseURL}`. `copyright` is appended to the original copyright, `license` / `licenseURL` are used only when the original font has none.
   - `tol`: tolerance of the cubic to quadratic conversion, in font units ( default `upm / 1000` )
   - `progress(done, total)`, `batch` ( glyphs per batch, default 40 ): glyphs are converted in batches to keep the page responsive
   - `keepNotdef`: keep `.notdef` as is ( default `true` )
 - `xfcraft.register(effect)`, `xfcraft.effects`, `xfcraft.defaults(effect)`: a simple registry for effects ( see `src/effects/` for samples )
 - `xfcraft.weight(font, loc)`: stroke weight of a font relative to its em, useful to scale effect params
 - `xfcraft.hash(value)`: 12 hex digits hash of any JSON value, e.g. to name fonts after their settings
 - `xfcraft.lib`: outline tools - `stroke`, `bool`, `clean`, `uniteAll`, `dilate`, `erode`, `ring`, `toPolys`, `clipBand`, `coverage`, `warp`, `rect`, `circle`, `poly`, `star`, `bbox`, `translate`, `rand`, and conversions between commands, PathKit ( `toPk`, `fromPk` ) and paper.js ( `toPaper`, `fromPaper` ). `coverage` and the result check of `bool` need a canvas ( browser ).


## What is changed in the font

 - `glyf`, `loca`, `hmtx`, `head`, `hhea`, `maxp` and `name` are rewritten. `cmap` is rewritten with `codes`.
 - Dropped: hinting ( `fpgm`, `prep`, `cvt`, `hdmx`, `LTSH`, `VDMX` ), bitmap and SVG glyphs ( `EBDT`, `EBLC`, `CBDT`, `CBLC`, `sbix`, `SVG` ), CFF ( `CFF`, `VORG` ), variations ( `fvar`, `gvar`, `avar`, `cvar`, `HVAR`, `VVAR`, `MVAR`, `STAT` ) and `DSIG`.
 - Fonts made from an `opentype.js` Font ( without the original file ) get freshly built basic tables and no layout features.


## Limitations

 - CFF2 variable fonts are not supported.
 - Variations of `GPOS` values ( e.g. kerning that changes with weight ) are not applied; the default values are kept.
 - woff / woff2 / ttc files need to be converted to ttf / otf first.


## License

MIT. The sample font in `web/static/assets/fonts/jost` is Jost by indestructible type*, under the SIL Open Font License ( see the `OFL.txt` next to it ).

Most open fonts are under the OFL, which does not allow a modified font to use the original's Reserved Font Names. Give the new font its own name.
