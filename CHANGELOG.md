# Change Logs

## v0.0.1

 - init release: read ttf / otf ( or an opentype.js Font ), run an effect on every glyph and write the result back as a TrueType font
   - patch the original font: GSUB / GPOS / kern / OS/2 and other tables are kept, glyph ids unchanged
   - CFF outlines are converted to TrueType ( cubic to quadratic )
   - variable fonts ( TrueType outlines ): instance at a given location ( gvar, avar, HVAR )
   - partial fonts with `codes`, keeping glyphs reachable through GSUB
 - outline tools ( `xfcraft.lib` ): stroke ( PathKit ), boolean operations ( paper.js, checked by rasterizing ), band clipping, coverage
 - sample effects: Pearl Dots, Hollow Outline
 - demo page ( `npm start` )
